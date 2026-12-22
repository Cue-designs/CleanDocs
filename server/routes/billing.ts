import { eq } from "drizzle-orm";
import { Hono } from "hono";
import type Stripe from "stripe";
import { z } from "zod";
import { getUserPlan } from "../billing/plan.js";
import { stripe } from "../billing/stripe.js";
import {
  getOrCreateCustomer,
  syncSubscriptionById,
} from "../billing/subscriptions.js";
import { db, schema } from "../db/index.js";
import { env, requireEnv } from "../env.js";
import { ApiError, readJson, type AppEnv } from "../http.js";
import { log } from "../log.js";
import { requireUser } from "../middleware.js";

const checkoutSchema = z.object({ interval: z.enum(["month", "year"]) });
const syncSchema = z.object({
  sessionId: z.string().regex(/^cs_[A-Za-z0-9_]+$/, "Invalid checkout session."),
});

function billingConfig() {
  return requireEnv(env().stripe, "STRIPE_SECRET_KEY");
}

/** Signed-in billing actions: start checkout, open the portal, confirm. */
export const billingRoutes = new Hono<AppEnv>()
  .use("*", requireUser)

  .post("/checkout", async (c) => {
    const config = billingConfig();
    const { user } = c.get("session");
    const { interval } = await readJson(c, checkoutSchema);

    const plan = await getUserPlan(user.id);
    if (plan.plan === "pro") {
      throw new ApiError(409, "ALREADY_PRO", "You're already on Pro. Manage your plan from your account.");
    }

    const customer = await getOrCreateCustomer(user);
    const { appUrl } = env();
    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      line_items: [
        {
          price: interval === "year" ? config.priceYearly : config.priceMonthly,
          quantity: 1,
        },
      ],
      allow_promotion_codes: true,
      subscription_data: { metadata: { userId: user.id } },
      metadata: { userId: user.id },
      success_url: `${appUrl}/account?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/pricing?checkout=cancelled`,
    });
    if (!session.url) {
      throw new ApiError(502, "CHECKOUT_FAILED", "Stripe didn't return a checkout page.");
    }
    return c.json({ url: session.url });
  })

  .post("/portal", async (c) => {
    billingConfig();
    const { user } = c.get("session");
    const [row] = await db()
      .select({ customerId: schema.subscription.stripeCustomerId })
      .from(schema.subscription)
      .where(eq(schema.subscription.userId, user.id))
      .limit(1);
    if (!row) {
      throw new ApiError(404, "NO_BILLING_ACCOUNT", "You don't have a billing account yet.");
    }
    const portal = await stripe().billingPortal.sessions.create({
      customer: row.customerId,
      return_url: `${env().appUrl}/account`,
    });
    return c.json({ url: portal.url });
  })

  /**
   * Called by the account page right after checkout so the plan updates
   * immediately, even if the webhook hasn't arrived yet.
   */
  .post("/sync", async (c) => {
    billingConfig();
    const { user } = c.get("session");
    const { sessionId } = await readJson(c, syncSchema);
    const session = await stripe().checkout.sessions.retrieve(sessionId);
    const [row] = await db()
      .select({ customerId: schema.subscription.stripeCustomerId })
      .from(schema.subscription)
      .where(eq(schema.subscription.userId, user.id))
      .limit(1);
    const customer =
      typeof session.customer === "string" ? session.customer : session.customer?.id;
    if (!row || customer !== row.customerId) {
      throw new ApiError(404, "CHECKOUT_NOT_FOUND", "This checkout doesn't belong to your account.");
    }
    const subscriptionId =
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id;
    if (subscriptionId) await syncSubscriptionById(subscriptionId);
    const plan = await getUserPlan(user.id);
    return c.json({ plan: plan.plan });
  });

const SUBSCRIPTION_EVENTS = new Set<Stripe.Event["type"]>([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

/** Stripe webhook endpoint, authenticated by its signature. */
export const stripeWebhookRoutes = new Hono<AppEnv>().post("/webhook", async (c) => {
  const config = billingConfig();
  const signature = c.req.header("stripe-signature");
  if (!signature) {
    throw new ApiError(400, "MISSING_SIGNATURE", "Missing Stripe-Signature header.");
  }
  const payload = await c.req.text();

  let event: Stripe.Event;
  try {
    event = await stripe().webhooks.constructEventAsync(
      payload,
      signature,
      config.webhookSecret,
    );
  } catch {
    throw new ApiError(400, "INVALID_SIGNATURE", "Webhook signature verification failed.");
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const subscriptionId =
      typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id;
    if (session.mode === "subscription" && subscriptionId) {
      await syncSubscriptionById(subscriptionId);
    }
  } else if (SUBSCRIPTION_EVENTS.has(event.type)) {
    const subscription = event.data.object as Stripe.Subscription;
    await syncSubscriptionById(subscription.id);
  } else if (event.type === "invoice.payment_failed") {
    log.warn("stripe invoice payment failed", { eventId: event.id });
  }

  return c.json({ received: true });
});
