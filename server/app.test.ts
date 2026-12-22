import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  Browser,
  configureTestEnv,
  createTestDatabase,
  linkFrom,
  totp,
  type SentEmail,
} from "./test/harness.js";

const sent = vi.hoisted(() => [] as SentEmail[]);

vi.mock("./email/send.js", () => ({
  sendEmail: async (to: string, content: { subject: string; text: string }) => {
    sent.push({ to, subject: content.subject, text: content.text });
  },
}));

// Keep background work (emails) in-process during tests.
vi.mock("@vercel/functions", () => ({
  waitUntil: (promise: Promise<unknown>) => void promise,
}));

configureTestEnv();

const { app } = await import("./app.js");
const { setDatabaseForTests, schema } = await import("./db/index.js");
const { resetEnvCache } = await import("./env.js");

type TestDb = Awaited<ReturnType<typeof createTestDatabase>>["database"];
let client: PGlite;
let database: TestDb;

const fetcher = (request: Request) => app.fetch(request);
const newBrowser = () => new Browser(fetcher);

const lastEmailTo = (to: string, subject: RegExp) =>
  [...sent].reverse().find((e) => e.to === to && subject.test(e.subject));

/** Signs up, verifies the email and returns a signed-in browser. */
async function signedInUser(email: string, password = "correct horse battery") {
  const browser = newBrowser();
  const signUp = await browser.request("/api/auth/sign-up/email", {
    method: "POST",
    json: { email, password, name: "Test User", callbackURL: "/workspace" },
  });
  expect(signUp.status).toBe(200);
  const verify = await browser.request(linkFrom(lastEmailTo(email, /verify/i)));
  expect([200, 302]).toContain(verify.status);
  expect(browser.hasCookie("session_token")).toBe(true);
  return browser;
}

async function createDoc(browser: Browser, title = "Users API", json = '{"a":1}') {
  return browser.request("/api/docs", {
    method: "POST",
    json: { title, json, descriptions: { a: "First field" }, options: { style: "type" } },
  });
}

beforeAll(async () => {
  resetEnvCache();
  ({ client, database } = await createTestDatabase());
  setDatabaseForTests(database);
});

afterAll(async () => {
  await client.close();
});

beforeEach(() => {
  sent.length = 0;
});

describe("public endpoints", () => {
  it("serves health and config", async () => {
    const browser = newBrowser();
    expect((await browser.request("/api/health")).status).toBe(200);
    const config = await (await browser.request("/api/config")).json();
    expect(config).toMatchObject({
      googleEnabled: false,
      billingEnabled: false,
      prices: { month: 2, year: 19 },
    });
  });

  it("returns JSON 404s for unknown routes", async () => {
    const response = await newBrowser().request("/api/does-not-exist");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});

describe("email + password auth", () => {
  it("requires email verification before sign-in, then signs in", async () => {
    const email = "verify@example.com";
    const browser = newBrowser();
    const signUp = await browser.request("/api/auth/sign-up/email", {
      method: "POST",
      json: { email, password: "long enough pw", name: "Ver" },
    });
    expect(signUp.status).toBe(200);
    expect(lastEmailTo(email, /verify/i)).toBeDefined();

    const early = await browser.request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password: "long enough pw" },
    });
    expect(early.status).toBe(403);

    await browser.request(linkFrom(lastEmailTo(email, /verify/i)));
    expect(lastEmailTo(email, /welcome/i)).toBeDefined();

    const signIn = await newBrowser().request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password: "long enough pw" },
    });
    expect(signIn.status).toBe(200);
  });

  it("rate-limits repeated sign-up attempts from one client", async () => {
    const browser = newBrowser();
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const response = await browser.request("/api/auth/sign-up/email", {
        method: "POST",
        json: { email: `flood${i}@example.com`, password: "long enough pw", name: "F" },
      });
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 3)).toEqual([200, 200, 200]);
    expect(statuses[3]).toBe(429);
  });

  it("rejects passwords shorter than 8 characters", async () => {
    const response = await newBrowser().request("/api/auth/sign-up/email", {
      method: "POST",
      json: { email: "short@example.com", password: "1234567", name: "S" },
    });
    expect(response.status).toBe(400);
  });

  it("resets a password by email and sends a security alert", async () => {
    const email = "reset@example.com";
    await signedInUser(email, "original password");
    const browser = newBrowser();
    const request = await browser.request("/api/auth/request-password-reset", {
      method: "POST",
      json: { email, redirectTo: "/reset-password" },
    });
    expect(request.status).toBe(200);
    const link = new URL(linkFrom(lastEmailTo(email, /reset/i)));
    const token = link.pathname.split("/").pop()!;

    const reset = await browser.request("/api/auth/reset-password", {
      method: "POST",
      json: { token, newPassword: "brand new password" },
    });
    expect(reset.status).toBe(200);
    expect(lastEmailTo(email, /password was changed/i)).toBeDefined();

    const signIn = await newBrowser().request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password: "brand new password" },
    });
    expect(signIn.status).toBe(200);
  });
});

describe("csrf protection", () => {
  it("blocks state-changing API calls from other origins", async () => {
    const browser = await signedInUser("csrf@example.com");
    const response = await browser.request("/api/docs", {
      method: "POST",
      headers: { origin: "https://evil.example" },
      json: { title: "x", json: "{}" },
    });
    expect(response.status).toBe(403);
  });
});

describe("saved docs", () => {
  it("requires sign-in", async () => {
    expect((await newBrowser().request("/api/docs")).status).toBe(401);
  });

  it("creates, lists, reads, updates and deletes a doc", async () => {
    const browser = await signedInUser("docs@example.com");
    const created = await createDoc(browser);
    expect(created.status).toBe(201);
    const { doc } = await created.json();
    expect(doc).toMatchObject({ title: "Users API", sizeBytes: 7, readOnly: false });

    const list = await (await browser.request("/api/docs?q=users")).json();
    expect(list.docs).toHaveLength(1);
    expect(list.docs[0]).not.toHaveProperty("json");

    const one = await (await browser.request(`/api/docs/${doc.id}`)).json();
    expect(one.doc).toMatchObject({
      json: '{"a":1}',
      descriptions: { a: "First field" },
      options: { style: "type" },
    });

    const patched = await browser.request(`/api/docs/${doc.id}`, {
      method: "PATCH",
      json: { title: "Renamed", json: '{"b":2}', descriptions: { b: "", c: "kept" } },
    });
    expect(patched.status).toBe(200);
    const reread = await (await browser.request(`/api/docs/${doc.id}`)).json();
    expect(reread.doc).toMatchObject({ title: "Renamed", descriptions: { c: "kept" } });

    expect(
      (await browser.request(`/api/docs/${doc.id}`, { method: "DELETE" })).status,
    ).toBe(204);
    expect((await browser.request(`/api/docs/${doc.id}`)).status).toBe(404);
  });

  it("validates input", async () => {
    const browser = await signedInUser("validate@example.com");
    expect((await createDoc(browser, "", "{}")).status).toBe(400);
    expect((await createDoc(browser, "Bad", "{nope")).status).toBe(400);
  });

  it("hides other users' docs", async () => {
    const owner = await signedInUser("owner@example.com");
    const other = await signedInUser("other@example.com");
    const { doc } = await (await createDoc(owner)).json();
    expect((await other.request(`/api/docs/${doc.id}`)).status).toBe(404);
    expect(
      (await other.request(`/api/docs/${doc.id}`, { method: "DELETE" })).status,
    ).toBe(404);
  });

  it("enforces the free plan's doc count and size limits", async () => {
    const browser = await signedInUser("limits@example.com");
    const big = JSON.stringify({ data: "x".repeat(100_001) });
    const tooBig = await createDoc(browser, "Big", big);
    expect(tooBig.status).toBe(413);
    expect(await tooBig.json()).toMatchObject({ error: { code: "DOC_TOO_LARGE" } });

    for (let i = 0; i < 10; i++) {
      expect((await createDoc(browser, `Doc ${i}`)).status).toBe(201);
    }
    const eleventh = await createDoc(browser, "One too many");
    expect(eleventh.status).toBe(403);
    expect(await eleventh.json()).toMatchObject({ error: { code: "DOC_LIMIT_REACHED" } });

    const me = await (await browser.request("/api/me")).json();
    expect(me).toMatchObject({ plan: "free", usage: { docs: 10 }, hasPassword: true });
  });

  it("makes the newest docs above the limit read-only after a downgrade", async () => {
    const email = "downgrade@example.com";
    const browser = await signedInUser(email);
    const [owner] = await database
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, email));
    await database.insert(schema.subscription).values({
      userId: owner.id,
      stripeCustomerId: "cus_test_downgrade",
      stripeSubscriptionId: "sub_test_downgrade",
      status: "active",
    });

    const ids: string[] = [];
    for (let i = 0; i < 12; i++) {
      const { doc } = await (await createDoc(browser, `Pro doc ${i}`)).json();
      ids.push(doc.id);
    }
    await database
      .update(schema.subscription)
      .set({ status: "canceled" })
      .where(eq(schema.subscription.userId, owner.id));

    const list = await (await browser.request("/api/docs?sort=created")).json();
    const readOnly = list.docs.filter((d: { readOnly: boolean }) => d.readOnly);
    expect(readOnly.map((d: { id: string }) => d.id).sort()).toEqual(
      ids.slice(10).sort(),
    );

    const blocked = await browser.request(`/api/docs/${ids[11]}`, {
      method: "PATCH",
      json: { title: "Edit" },
    });
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toMatchObject({ error: { code: "DOC_READ_ONLY" } });
    const allowed = await browser.request(`/api/docs/${ids[0]}`, {
      method: "PATCH",
      json: { title: "Edit" },
    });
    expect(allowed.status).toBe(200);
  });
});

describe("share links", () => {
  it("shares a doc publicly and revokes it", async () => {
    const browser = await signedInUser("share@example.com");
    const { doc } = await (await createDoc(browser)).json();
    const { shareId } = await (
      await browser.request(`/api/docs/${doc.id}/share`, { method: "POST" })
    ).json();
    expect(shareId).toMatch(/^[0-9A-Za-z]{24}$/);

    const again = await (
      await browser.request(`/api/docs/${doc.id}/share`, { method: "POST" })
    ).json();
    expect(again.shareId).toBe(shareId);

    const visitor = newBrowser();
    const shared = await visitor.request(`/api/share/${shareId}`);
    expect(shared.status).toBe(200);
    const body = await shared.json();
    expect(body.doc).toMatchObject({ title: "Users API", json: '{"a":1}' });
    expect(body.doc).not.toHaveProperty("userId");

    await browser.request(`/api/docs/${doc.id}/share`, { method: "DELETE" });
    expect((await visitor.request(`/api/share/${shareId}`)).status).toBe(404);
  });
});

describe("admin and bans", () => {
  it("hides the admin API from regular users", async () => {
    const browser = await signedInUser("regular@example.com");
    expect((await browser.request("/api/admin/stats")).status).toBe(404);
  });

  it("bans a user: sessions end, sign-in and share links stop working", async () => {
    const admin = await signedInUser("admin@example.com");
    const email = "banme@example.com";
    const user = await signedInUser(email, "ban me please");
    const { doc } = await (await createDoc(user)).json();
    const { shareId } = await (
      await user.request(`/api/docs/${doc.id}/share`, { method: "POST" })
    ).json();

    const stats = await (await admin.request("/api/admin/stats")).json();
    expect(stats.users).toBeGreaterThan(1);
    const { users } = await (
      await admin.request(`/api/admin/users?q=${encodeURIComponent(email)}`)
    ).json();
    expect(users).toHaveLength(1);

    const ban = await admin.request(`/api/admin/users/${users[0].id}/ban`, {
      method: "POST",
      json: { reason: "spam" },
    });
    expect(ban.status).toBe(200);

    expect((await user.request("/api/me")).status).toBe(401);
    expect((await newBrowser().request(`/api/share/${shareId}`)).status).toBe(404);
    const signIn = await newBrowser().request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password: "ban me please" },
    });
    expect(signIn.status).toBe(403);

    await admin.request(`/api/admin/users/${users[0].id}/unban`, {
      method: "POST",
    });
    const retry = await newBrowser().request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password: "ban me please" },
    });
    expect(retry.status).toBe(200);
  });
});

describe("two-factor authentication", () => {
  it("enables TOTP and challenges the next password sign-in", async () => {
    const email = "twofa@example.com";
    const password = "two factor pass";
    const browser = await signedInUser(email, password);

    const enable = await browser.request("/api/auth/two-factor/enable", {
      method: "POST",
      json: { password },
    });
    expect(enable.status).toBe(200);
    const { totpURI, backupCodes } = await enable.json();
    expect(backupCodes.length).toBeGreaterThan(0);
    const secret = new URL(totpURI).searchParams.get("secret")!;

    const confirm = await browser.request("/api/auth/two-factor/verify-totp", {
      method: "POST",
      json: { code: totp(secret) },
    });
    expect(confirm.status).toBe(200);

    const fresh = newBrowser();
    const signIn = await fresh.request("/api/auth/sign-in/email", {
      method: "POST",
      json: { email, password },
    });
    expect(await signIn.json()).toMatchObject({ twoFactorRedirect: true });
    expect((await fresh.request("/api/me")).status).toBe(401);

    const verify = await fresh.request("/api/auth/two-factor/verify-totp", {
      method: "POST",
      json: { code: totp(secret), trustDevice: false },
    });
    expect(verify.status).toBe(200);
    expect((await fresh.request("/api/me")).status).toBe(200);
  });
});

describe("account deletion", () => {
  it("emails a confirmation link and deletes the account and its docs", async () => {
    const email = "delete@example.com";
    const browser = await signedInUser(email);
    await createDoc(browser);
    const [owner] = await database
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, email));

    const request = await browser.request("/api/auth/delete-user", {
      method: "POST",
      json: { callbackURL: "/signin?deleted=1" },
    });
    expect(request.status).toBe(200);
    // Nothing is deleted until the emailed link is opened.
    expect(
      await database.select().from(schema.doc).where(eq(schema.doc.userId, owner.id)),
    ).toHaveLength(1);

    const confirm = await browser.request(
      linkFrom(lastEmailTo(email, /confirm deleting/i)),
    );
    expect([200, 302]).toContain(confirm.status);

    expect(
      await database.select().from(schema.user).where(eq(schema.user.id, owner.id)),
    ).toHaveLength(0);
    expect(
      await database.select().from(schema.doc).where(eq(schema.doc.userId, owner.id)),
    ).toHaveLength(0);
    expect(lastEmailTo(email, /was deleted/i)).toBeDefined();
  });
});

describe("billing", () => {
  it("reports billing as not configured without Stripe keys", async () => {
    const browser = await signedInUser("billing@example.com");
    const response = await browser.request("/api/billing/checkout", {
      method: "POST",
      json: { interval: "month" },
    });
    expect(response.status).toBe(503);
  });
});
