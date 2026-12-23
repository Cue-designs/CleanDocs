import type { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  authHelpers,
  configureTestEnv,
  createTestDatabase,
  linkFrom,
  type SentEmail,
} from "./test/harness.js";

const sent = vi.hoisted(() => [] as SentEmail[]);

vi.mock("./email/send.js", () => ({
  sendEmail: async (to: string, content: { subject: string; text: string }) => {
    sent.push({ to, subject: content.subject, text: content.text });
  },
}));
vi.mock("@vercel/functions", () => ({
  waitUntil: (promise: Promise<unknown>) => void promise,
}));

const WEBHOOK_SECRET = "whsec_test_secret";
configureTestEnv({
  STRIPE_SECRET_KEY: "sk_test_fake",
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  STRIPE_PRICE_PRO_MONTHLY: "price_month",
  STRIPE_PRICE_PRO_YEARLY: "price_year",
});

const { app } = await import("./app.js");
const { setDatabaseForTests, schema } = await import("./db/index.js");
const { stripe } = await import("./billing/stripe.js");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>["database"];
let client: PGlite;
let database: TestDb;

const fetcher = (request: Request) => app.fetch(request);
const { newBrowser, lastEmailTo, signedInUser } = authHelpers(fetcher, sent);

/** The subscription Stripe "returns" when the app retrieves it. */
let remote: Stripe.Subscription;

function subscription(
  overrides: Partial<{
    id: string;
    customer: string;
    status: Stripe.Subscription.Status;
    cancelAtPeriodEnd: boolean;
    price: string;
    interval: "month" | "year";
  }> = {},
): Stripe.Subscription {
  return {
    id: overrides.id ?? "sub_1",
    object: "subscription",
    customer: overrides.customer ?? "cus_1",
    status: overrides.status ?? "active",
    cancel_at_period_end: overrides.cancelAtPeriodEnd ?? false,
    cancel_at: null,
    metadata: {},
    items: {
      object: "list",
      data: [
        {
          price: {
            id: overrides.price ?? "price_month",
            recurring: { interval: overrides.interval ?? "month" },
          },
          current_period_end: 1_900_000_000,
        },
      ],
    },
  } as unknown as Stripe.Subscription;
}

async function sendWebhook(type: string, object: unknown, secret = WEBHOOK_SECRET) {
  const payload = JSON.stringify({
    id: `evt_${Math.random().toString(36).slice(2)}`,
    object: "event",
    type,
    data: { object },
  });
  const signature = await stripe().webhooks.generateTestHeaderStringAsync({ payload, secret });
  return newBrowser().request("/api/stripe/webhook", {
    method: "POST",
    headers: { "stripe-signature": signature, "content-type": "application/json", origin: "https://stripe.com" },
    body: payload,
  });
}

async function userWithCustomer(email: string, customerId: string) {
  const browser = await signedInUser(email);
  const [row] = await database
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, email));
  await database
    .insert(schema.subscription)
    .values({ userId: row.id, stripeCustomerId: customerId });
  return { browser, userId: row.id };
}

beforeAll(async () => {
  ({ client, database } = await createTestDatabase());
  setDatabaseForTests(database);
});

afterAll(async () => {
  await client.close();
});

beforeEach(() => {
  sent.length = 0;
  const api = stripe();
  vi.spyOn(api.subscriptions, "retrieve").mockImplementation((async () => remote) as never);
});

describe("stripe webhook", () => {
  it("rejects missing and invalid signatures", async () => {
    const missing = await newBrowser().request("/api/stripe/webhook", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(missing.status).toBe(400);
    const forged = await sendWebhook("customer.subscription.updated", subscription(), "whsec_wrong");
    expect(forged.status).toBe(400);
  });

  it("activates Pro, notices cancellation and downgrades, emailing once each", async () => {
    const email = "subscriber@example.com";
    const { browser } = await userWithCustomer(email, "cus_1");

    remote = subscription();
    expect((await sendWebhook("customer.subscription.created", remote)).status).toBe(200);
    expect(await (await browser.request("/api/me")).json()).toMatchObject({
      plan: "pro",
      limits: { maxDocs: null, exports: true },
      subscription: { status: "active", interval: "month", cancelAtPeriodEnd: false },
    });
    expect(lastEmailTo(email, /pro is active/i)).toBeDefined();

    // Stripe retries the same event: no duplicate email.
    sent.length = 0;
    await sendWebhook("customer.subscription.created", remote);
    expect(lastEmailTo(email, /pro is active/i)).toBeUndefined();

    remote = subscription({ cancelAtPeriodEnd: true });
    await sendWebhook("customer.subscription.updated", remote);
    expect(await (await browser.request("/api/me")).json()).toMatchObject({
      plan: "pro",
      subscription: { cancelAtPeriodEnd: true },
    });
    expect(lastEmailTo(email, /was cancelled/i)).toBeDefined();

    sent.length = 0;
    remote = subscription({ status: "canceled", cancelAtPeriodEnd: true });
    await sendWebhook("customer.subscription.deleted", remote);
    expect(await (await browser.request("/api/me")).json()).toMatchObject({ plan: "free" });
    expect(lastEmailTo(email, /was cancelled/i)).toBeUndefined();
  });

  it("syncs from checkout.session.completed", async () => {
    const { browser } = await userWithCustomer("checkout@example.com", "cus_2");
    remote = subscription({ id: "sub_2", customer: "cus_2", price: "price_year", interval: "year" });
    await sendWebhook("checkout.session.completed", {
      id: "cs_test_1",
      object: "checkout.session",
      mode: "subscription",
      subscription: "sub_2",
      customer: "cus_2",
    });
    expect(await (await browser.request("/api/me")).json()).toMatchObject({
      plan: "pro",
      subscription: { interval: "year" },
    });
  });
});

describe("checkout", () => {
  it("creates a customer once and opens Checkout for the chosen interval", async () => {
    const api = stripe();
    const createCustomer = vi
      .spyOn(api.customers, "create")
      .mockImplementation((async () => ({ id: "cus_new" })) as never);
    const createSession = vi
      .spyOn(api.checkout.sessions, "create")
      .mockImplementation((async () => ({ url: "https://checkout.stripe.com/c/pay/test" })) as never);

    const browser = await signedInUser("buyer@example.com");
    const response = await browser.request("/api/billing/checkout", {
      method: "POST",
      json: { interval: "year" },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ url: "https://checkout.stripe.com/c/pay/test" });
    expect(createCustomer).toHaveBeenCalledTimes(1);
    expect(createSession.mock.calls[0][0]).toMatchObject({
      mode: "subscription",
      customer: "cus_new",
      allow_promotion_codes: true,
      line_items: [{ price: "price_year", quantity: 1 }],
    });

    await browser.request("/api/billing/checkout", { method: "POST", json: { interval: "month" } });
    expect(createCustomer).toHaveBeenCalledTimes(1);
    expect(createSession.mock.calls[1][0]).toMatchObject({
      line_items: [{ price: "price_month", quantity: 1 }],
    });
  });

  it("refuses a second subscription for Pro users", async () => {
    const { browser } = await userWithCustomer("already@example.com", "cus_3");
    remote = subscription({ id: "sub_3", customer: "cus_3" });
    await sendWebhook("customer.subscription.created", remote);
    const response = await browser.request("/api/billing/checkout", {
      method: "POST",
      json: { interval: "month" },
    });
    expect(response.status).toBe(409);
  });
});

describe("account deletion with a subscription", () => {
  it("cancels the Stripe subscription before deleting the account", async () => {
    const email = "leaving@example.com";
    const { browser } = await userWithCustomer(email, "cus_4");
    remote = subscription({ id: "sub_4", customer: "cus_4" });
    await sendWebhook("customer.subscription.created", remote);
    const cancel = vi
      .spyOn(stripe().subscriptions, "cancel")
      .mockImplementation((async () => ({ id: "sub_4", status: "canceled" })) as never);

    await browser.request("/api/auth/delete-user", { method: "POST", json: { callbackURL: "/" } });
    await browser.request(linkFrom(lastEmailTo(email, /confirm deleting/i)));

    expect(cancel).toHaveBeenCalledWith("sub_4", { prorate: false });
    const rows = await database.select().from(schema.user).where(eq(schema.user.email, email));
    expect(rows).toHaveLength(0);
  });
});
