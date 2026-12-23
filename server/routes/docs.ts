import { and, asc, count, desc, eq, ilike } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { byteLength, formatBytes, type PlanLimits } from "../../shared/plans.js";
import { getUserPlan } from "../billing/plan.js";
import { db, schema } from "../db/index.js";
import { ApiError, readJson, type AppEnv } from "../http.js";
import { newId, randomToken } from "../ids.js";
import { requireUser } from "../middleware.js";

const { doc } = schema;

const MAX_DESCRIPTIONS = 5000;
const LIST_LIMIT = 500;

const titleSchema = z.string().trim().min(1, "Title is required.").max(120);
const jsonSchema = z.string().min(1, "JSON is required.");
const descriptionsSchema = z
  .record(z.string().max(500), z.string().trim().max(1000))
  .refine((value) => Object.keys(value).length <= MAX_DESCRIPTIONS, {
    message: `At most ${MAX_DESCRIPTIONS} descriptions.`,
  });
const optionsSchema = z
  .object({
    rootName: z.string().trim().max(100).optional(),
    style: z.enum(["interface", "type"]).optional(),
    exportTypes: z.boolean().optional(),
    readonly: z.boolean().optional(),
  })
  .strict();

const createSchema = z.object({
  title: titleSchema,
  json: jsonSchema,
  descriptions: descriptionsSchema.default({}),
  options: optionsSchema.default({}),
});

const updateSchema = z
  .object({
    title: titleSchema.optional(),
    json: jsonSchema.optional(),
    descriptions: descriptionsSchema.optional(),
    options: optionsSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Nothing to update.",
  });

const listQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  sort: z.enum(["updated", "created", "name"]).default("updated"),
});

/** Drops empty descriptions so only real edits are stored. */
function cleanDescriptions(descriptions: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(descriptions).filter(([, value]) => value.length > 0),
  );
}

/** Validates JSON text and its size against the plan, returning its size. */
function checkJson(json: string, limits: PlanLimits): number {
  const size = byteLength(json);
  if (size > limits.maxDocBytes) {
    throw new ApiError(
      413,
      "DOC_TOO_LARGE",
      `This JSON is ${formatBytes(size)}. Your plan saves docs up to ${formatBytes(limits.maxDocBytes)}.`,
    );
  }
  try {
    JSON.parse(json);
  } catch {
    throw new ApiError(400, "INVALID_JSON_DOC", "The doc's JSON is not valid.");
  }
  return size;
}

/**
 * Docs a user can no longer edit on their current plan: beyond the doc
 * limit (oldest docs stay editable, newer ones become read-only) or larger
 * than the plan's size limit. Nothing is ever deleted.
 */
async function readOnlyIds(userId: string, limits: PlanLimits) {
  const ids = new Set<string>();
  if (limits.maxDocs === null) return ids;
  const rows = await db()
    .select({ id: doc.id, sizeBytes: doc.sizeBytes })
    .from(doc)
    .where(eq(doc.userId, userId))
    .orderBy(asc(doc.createdAt), asc(doc.id));
  rows.forEach((row, index) => {
    if (index >= limits.maxDocs! || row.sizeBytes > limits.maxDocBytes) {
      ids.add(row.id);
    }
  });
  return ids;
}

const summaryColumns = {
  id: doc.id,
  title: doc.title,
  sizeBytes: doc.sizeBytes,
  shareId: doc.shareId,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
};

async function findOwnedDoc(userId: string, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db()
    .select()
    .from(doc)
    .where(and(eq(doc.id, id), eq(doc.userId, userId)))
    .limit(1);
  return row ?? null;
}

function notFound(): never {
  throw new ApiError(404, "DOC_NOT_FOUND", "This doc doesn't exist or isn't yours.");
}

export const docsRoutes = new Hono<AppEnv>()
  .use("*", requireUser)

  .get("/", async (c) => {
    const userId = c.get("session").user.id;
    const query = listQuerySchema.safeParse(c.req.query());
    if (!query.success) throw new ApiError(400, "INVALID_INPUT", "Invalid query.");
    const { q, sort } = query.data;

    const filters = [eq(doc.userId, userId)];
    if (q) {
      const escaped = q.replace(/[\\%_]/g, (char) => `\\${char}`);
      filters.push(ilike(doc.title, `%${escaped}%`));
    }
    const order =
      sort === "name"
        ? [asc(doc.title), desc(doc.updatedAt)]
        : sort === "created"
          ? [desc(doc.createdAt)]
          : [desc(doc.updatedAt)];

    const { limits } = await getUserPlan(userId);
    const [rows, readOnly] = await Promise.all([
      db()
        .select(summaryColumns)
        .from(doc)
        .where(and(...filters))
        .orderBy(...order)
        .limit(LIST_LIMIT),
      readOnlyIds(userId, limits),
    ]);
    return c.json({
      docs: rows.map((row) => ({ ...row, readOnly: readOnly.has(row.id) })),
    });
  })

  .post("/", async (c) => {
    const userId = c.get("session").user.id;
    const input = await readJson(c, createSchema);
    const { limits } = await getUserPlan(userId);
    const sizeBytes = checkJson(input.json, limits);

    if (limits.maxDocs !== null) {
      const [{ total }] = await db()
        .select({ total: count() })
        .from(doc)
        .where(eq(doc.userId, userId));
      if (total >= limits.maxDocs) {
        throw new ApiError(
          403,
          "DOC_LIMIT_REACHED",
          `The free plan saves up to ${limits.maxDocs} docs. Delete one or upgrade to Pro for unlimited docs.`,
        );
      }
    }

    const [created] = await db()
      .insert(doc)
      .values({
        id: newId(),
        userId,
        title: input.title,
        json: input.json,
        descriptions: cleanDescriptions(input.descriptions),
        options: input.options,
        sizeBytes,
      })
      .returning();
    return c.json({ doc: { ...created, readOnly: false } }, 201);
  })

  .get("/:id", async (c) => {
    const userId = c.get("session").user.id;
    const found = await findOwnedDoc(userId, c.req.param("id"));
    if (!found) notFound();
    const { limits } = await getUserPlan(userId);
    const readOnly = (await readOnlyIds(userId, limits)).has(found.id);
    return c.json({ doc: { ...found, readOnly } });
  })

  .patch("/:id", async (c) => {
    const userId = c.get("session").user.id;
    const input = await readJson(c, updateSchema);
    const found = await findOwnedDoc(userId, c.req.param("id"));
    if (!found) notFound();

    const { limits } = await getUserPlan(userId);
    if ((await readOnlyIds(userId, limits)).has(found.id)) {
      throw new ApiError(
        403,
        "DOC_READ_ONLY",
        "This doc is read-only on the free plan. Upgrade to Pro or delete other docs to edit it.",
      );
    }

    const changes: Partial<typeof doc.$inferInsert> = {};
    if (input.title !== undefined) changes.title = input.title;
    if (input.json !== undefined) {
      changes.sizeBytes = checkJson(input.json, limits);
      changes.json = input.json;
    }
    if (input.descriptions !== undefined) {
      changes.descriptions = cleanDescriptions(input.descriptions);
    }
    if (input.options !== undefined) changes.options = input.options;

    const [updated] = await db()
      .update(doc)
      .set(changes)
      .where(and(eq(doc.id, found.id), eq(doc.userId, userId)))
      .returning(summaryColumns);
    return c.json({ doc: { ...updated, readOnly: false } });
  })

  .delete("/:id", async (c) => {
    const userId = c.get("session").user.id;
    const found = await findOwnedDoc(userId, c.req.param("id"));
    if (!found) notFound();
    await db()
      .delete(doc)
      .where(and(eq(doc.id, found.id), eq(doc.userId, userId)));
    return c.body(null, 204);
  })

  .post("/:id/share", async (c) => {
    const userId = c.get("session").user.id;
    const found = await findOwnedDoc(userId, c.req.param("id"));
    if (!found) notFound();
    if (found.shareId) return c.json({ shareId: found.shareId });
    const [updated] = await db()
      .update(doc)
      .set({ shareId: randomToken() })
      .where(and(eq(doc.id, found.id), eq(doc.userId, userId)))
      .returning({ shareId: doc.shareId });
    return c.json({ shareId: updated.shareId });
  })

  .delete("/:id/share", async (c) => {
    const userId = c.get("session").user.id;
    const found = await findOwnedDoc(userId, c.req.param("id"));
    if (!found) notFound();
    await db()
      .update(doc)
      .set({ shareId: null })
      .where(and(eq(doc.id, found.id), eq(doc.userId, userId)));
    return c.body(null, 204);
  });
