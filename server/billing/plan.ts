import { eq } from "drizzle-orm";
import { PLAN_LIMITS, type PlanId, type PlanLimits } from "../../shared/plans.js";
import { db, schema } from "../db/index.js";

/**
 * Stripe statuses that keep Pro features on. `past_due` is included as a
 * grace period while Stripe retries the payment; once Stripe gives up the
 * subscription moves to `unpaid` or `canceled` and the user drops to Free.
 */
const PRO_STATUSES = new Set(["active", "trialing", "past_due"]);

export type SubscriptionRow = typeof schema.subscription.$inferSelect;

export function planForSubscription(
  subscription: Pick<SubscriptionRow, "status"> | null | undefined,
): PlanId {
  return subscription?.status && PRO_STATUSES.has(subscription.status)
    ? "pro"
    : "free";
}

export interface UserPlan {
  plan: PlanId;
  limits: PlanLimits;
  subscription: SubscriptionRow | null;
}

export async function getUserPlan(userId: string): Promise<UserPlan> {
  const [subscription] = await db()
    .select()
    .from(schema.subscription)
    .where(eq(schema.subscription.userId, userId))
    .limit(1);
  const plan = planForSubscription(subscription);
  return {
    plan,
    limits: PLAN_LIMITS[plan],
    subscription: subscription ?? null,
  };
}
