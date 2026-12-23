import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { runInBackground } from "../background.js";
import { db, schema } from "../db/index.js";
import { sendEmail } from "../email/send.js";
import * as templates from "../email/templates.js";
import { env } from "../env.js";
import { log } from "../log.js";
import { planForSubscription } from "./plan.js";
import { intervalForPrice, stripe } from "./stripe.js";

interface BillingUser {
  id: string;
  email: string;
  name: string;
}

/** Returns the user's Stripe customer id, creating the customer once. */
export async function getOrCreateCustomer(user: BillingUser): Promise<string> {
  const database = db();
  const [existing] = await database
    .select({ customerId: schema.subscription.stripeCustomerId })
    .from(schema.subscription)
    .where(eq(schema.subscription.userId, user.id))
    .limit(1);
  if (existing) return existing.customerId;

  const customer = await stripe().customers.create(
    { email: user.email, name: user.name, metadata: { userId: user.id } },
    // Retries and double-clicks within 24h return the same customer.
    { idempotencyKey: `customer-${user.id}` },
  );
  await database
    .insert(schema.subscription)
    .values({ userId: user.id, stripeCustomerId: customer.id })
    .onConflictDoNothing();

  const [row] = await database
    .select({ customerId: schema.subscription.stripeCustomerId })
    .from(schema.subscription)
    .where(eq(schema.subscription.userId, user.id))
    .limit(1);
  return row?.customerId ?? customer.id;
}

function customerIdOf(subscription: Stripe.Subscription): string {
  return typeof subscription.customer === "string"
    ? subscription.customer
    : subscription.customer.id;
}

/**
 * Stores the latest state of a Stripe subscription and sends plan-change
 * emails. Always called with a subscription freshly retrieved from Stripe,
 * so out-of-order or repeated webhook events converge on the same state.
 */
export async function syncSubscription(subscription: Stripe.Subscription) {
  const database = db();
  const customerId = customerIdOf(subscription);

  const [row] = await database
    .select()
    .from(schema.subscription)
    .where(eq(schema.subscription.stripeCustomerId, customerId))
    .limit(1);

  const userId = row?.userId ?? subscription.metadata?.userId;
  if (!userId) {
    log.warn("stripe subscription for unknown customer", {
      customerId,
      subscriptionId: subscription.id,
    });
    return;
  }

  // An event for an old subscription must not override a newer active one.
  if (
    row?.stripeSubscriptionId &&
    row.stripeSubscriptionId !== subscription.id &&
    planForSubscription(row) === "pro" &&
    planForSubscription({ status: subscription.status }) === "free"
  ) {
    return;
  }

  const item = subscription.items.data[0];
  const priceId = item?.price.id ?? null;
  const recurring: string | undefined = item?.price.recurring?.interval;
  const interval: "month" | "year" | null =
    recurring === "month" ? "month" : recurring === "year" ? "year" : intervalForPrice(priceId);
  const currentPeriodEnd = item?.current_period_end
    ? new Date(item.current_period_end * 1000)
    : null;
  const cancelAtPeriodEnd =
    subscription.cancel_at_period_end || subscription.cancel_at !== null;

  const values = {
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    status: subscription.status,
    priceId,
    interval,
    currentPeriodEnd,
    cancelAtPeriodEnd,
  };
  await database
    .insert(schema.subscription)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: schema.subscription.userId, set: values });

  const before = planForSubscription(row);
  const after = planForSubscription(values);
  log.info("subscription synced", {
    userId,
    subscriptionId: subscription.id,
    status: subscription.status,
    plan: after,
  });

  let email: templates.EmailContent | null = null;
  const [owner] = await database
    .select({ email: schema.user.email, name: schema.user.name })
    .from(schema.user)
    .where(eq(schema.user.id, userId))
    .limit(1);
  if (!owner) return;

  const { appUrl } = env();
  if (before === "free" && after === "pro") {
    email = templates.proActivated(owner.name, interval, appUrl);
  } else if (
    before === "pro" &&
    after === "pro" &&
    !row?.cancelAtPeriodEnd &&
    cancelAtPeriodEnd
  ) {
    email = templates.proCancelled(owner.name, currentPeriodEnd, appUrl);
  } else if (before === "pro" && after === "free" && !row?.cancelAtPeriodEnd) {
    email = templates.proCancelled(owner.name, null, appUrl);
  }
  if (email) {
    runInBackground("plan email", sendEmail(owner.email, email));
  }
}

/** Fetches a subscription from Stripe and syncs it. */
export async function syncSubscriptionById(subscriptionId: string) {
  const subscription = await stripe().subscriptions.retrieve(subscriptionId);
  await syncSubscription(subscription);
}

/**
 * Cancels the user's subscription immediately (used before deleting an
 * account). Throws if Stripe can't be reached, so the account is not deleted
 * while a subscription is still billing.
 */
export async function cancelSubscriptionNow(userId: string) {
  const [row] = await db()
    .select()
    .from(schema.subscription)
    .where(eq(schema.subscription.userId, userId))
    .limit(1);
  if (!row?.stripeSubscriptionId) return;
  if (row.status === "canceled" || row.status === "incomplete_expired") return;
  await stripe().subscriptions.cancel(row.stripeSubscriptionId, {
    prorate: false,
  });
  log.info("subscription cancelled for account deletion", { userId });
}
