import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { db, schema } from "../db/index.js";
import { ApiError, type AppEnv } from "../http.js";
import { SHARE_ID_PATTERN } from "../ids.js";

const { doc, user } = schema;

/** Public, read-only access to docs whose owner turned sharing on. */
export const shareRoutes = new Hono<AppEnv>().get("/:shareId", async (c) => {
  const shareId = c.req.param("shareId");
  if (!SHARE_ID_PATTERN.test(shareId)) {
    throw new ApiError(404, "SHARE_NOT_FOUND", "This share link doesn't exist or was turned off.");
  }
  const [row] = await db()
    .select({
      title: doc.title,
      json: doc.json,
      descriptions: doc.descriptions,
      options: doc.options,
      updatedAt: doc.updatedAt,
    })
    .from(doc)
    .innerJoin(user, eq(user.id, doc.userId))
    // Suspended accounts' links stop working.
    .where(and(eq(doc.shareId, shareId), eq(user.banned, false)))
    .limit(1);
  if (!row) {
    throw new ApiError(404, "SHARE_NOT_FOUND", "This share link doesn't exist or was turned off.");
  }
  c.header("X-Robots-Tag", "noindex");
  return c.json({ doc: row });
});
