import { and, count, desc, eq, gte, ilike, inArray, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { ApiError, readJson, type AppEnv } from "../http.js";
import { log } from "../log.js";
import { isAdminUser, requireAdmin, requireUser } from "../middleware.js";

const { user, doc, subscription, session } = schema;
const PRO_STATUSES = ["active", "trialing", "past_due"];
const PAGE_SIZE = 25;

const listSchema = z.object({
  q: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
const banSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const docCount = sql<number>`(select count(*)::int from ${doc} where ${doc.userId} = ${user.id})`;

/** Admin-only endpoints; non-admins get a 404 so the area isn't advertised. */
export const adminRoutes = new Hono<AppEnv>()
  .use("*", requireUser)
  .use("*", requireAdmin)

  .get("/stats", async (c) => {
    const database = db();
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [[users], [verified], [pro], [docs], [recent], [banned]] =
      await Promise.all([
        database.select({ n: count() }).from(user),
        database.select({ n: count() }).from(user).where(eq(user.emailVerified, true)),
        database
          .select({ n: count() })
          .from(subscription)
          .where(inArray(subscription.status, PRO_STATUSES)),
        database.select({ n: count() }).from(doc),
        database.select({ n: count() }).from(user).where(gte(user.createdAt, weekAgo)),
        database.select({ n: count() }).from(user).where(eq(user.banned, true)),
      ]);
    return c.json({
      users: users.n,
      verifiedUsers: verified.n,
      proSubscribers: pro.n,
      docs: docs.n,
      signupsLast7Days: recent.n,
      bannedUsers: banned.n,
    });
  })

  .get("/users", async (c) => {
    const parsed = listSchema.safeParse(c.req.query());
    if (!parsed.success) throw new ApiError(400, "INVALID_INPUT", "Invalid query.");
    const { q, page } = parsed.data;
    const filter = q
      ? (() => {
          const pattern = `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
          return or(ilike(user.email, pattern), ilike(user.name, pattern));
        })()
      : undefined;

    const database = db();
    const [rows, [total]] = await Promise.all([
      database
        .select({
          id: user.id,
          name: user.name,
          email: user.email,
          emailVerified: user.emailVerified,
          banned: user.banned,
          banReason: user.banReason,
          createdAt: user.createdAt,
          subscriptionStatus: subscription.status,
          docs: docCount,
        })
        .from(user)
        .leftJoin(subscription, eq(subscription.userId, user.id))
        .where(filter)
        .orderBy(desc(user.createdAt))
        .limit(PAGE_SIZE)
        .offset((page - 1) * PAGE_SIZE),
      database.select({ n: count() }).from(user).where(filter),
    ]);
    return c.json({
      users: rows.map(({ subscriptionStatus, ...row }) => ({
        ...row,
        plan:
          subscriptionStatus && PRO_STATUSES.includes(subscriptionStatus)
            ? "pro"
            : "free",
      })),
      page,
      pageSize: PAGE_SIZE,
      total: total.n,
    });
  })

  .post("/users/:id/ban", async (c) => {
    const admin = c.get("session").user;
    const { reason } = await readJson(c, banSchema);
    const targetId = c.req.param("id");
    const [target] = await db()
      .select({ id: user.id, email: user.email, emailVerified: user.emailVerified })
      .from(user)
      .where(eq(user.id, targetId))
      .limit(1);
    if (!target) throw new ApiError(404, "USER_NOT_FOUND", "User not found.");
    if (target.id === admin.id || isAdminUser(target)) {
      throw new ApiError(400, "CANNOT_BAN_ADMIN", "Admins can't be banned here.");
    }

    await db()
      .update(user)
      .set({ banned: true, banReason: reason || null })
      .where(eq(user.id, target.id));
    // End every session so the ban takes effect immediately.
    await db().delete(session).where(eq(session.userId, target.id));
    log.info("user banned", { adminId: admin.id, userId: target.id });
    return c.json({ ok: true });
  })

  .post("/users/:id/unban", async (c) => {
    const admin = c.get("session").user;
    const targetId = c.req.param("id");
    const [updated] = await db()
      .update(user)
      .set({ banned: false, banReason: null })
      .where(and(eq(user.id, targetId), eq(user.banned, true)))
      .returning({ id: user.id });
    if (!updated) throw new ApiError(404, "USER_NOT_FOUND", "No banned user with that id.");
    log.info("user unbanned", { adminId: admin.id, userId: targetId });
    return c.json({ ok: true });
  });
