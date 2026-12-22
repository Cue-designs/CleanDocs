import { and, count, eq } from "drizzle-orm";
import { Hono } from "hono";
import { getUserPlan } from "../billing/plan.js";
import { db, schema } from "../db/index.js";
import type { AppEnv } from "../http.js";
import { isAdminUser, requireUser } from "../middleware.js";

/** The signed-in user's plan, usage and account flags. */
export const meRoutes = new Hono<AppEnv>()
  .use("*", requireUser)
  .get("/", async (c) => {
    const { user } = c.get("session");
    const database = db();
    const [plan, [docs], [credential]] = await Promise.all([
      getUserPlan(user.id),
      database
        .select({ total: count() })
        .from(schema.doc)
        .where(eq(schema.doc.userId, user.id)),
      database
        .select({ id: schema.account.id })
        .from(schema.account)
        .where(
          and(
            eq(schema.account.userId, user.id),
            eq(schema.account.providerId, "credential"),
          ),
        )
        .limit(1),
    ]);
    const subscription = plan.subscription;
    return c.json({
      plan: plan.plan,
      limits: plan.limits,
      usage: { docs: docs?.total ?? 0 },
      subscription: subscription?.stripeSubscriptionId
        ? {
            status: subscription.status,
            interval: subscription.interval,
            currentPeriodEnd: subscription.currentPeriodEnd,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          }
        : null,
      hasPassword: Boolean(credential),
      isAdmin: isAdminUser(user),
    });
  });
