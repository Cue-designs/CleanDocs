/**
 * Integration-test harness: runs the real Hono app and Better Auth against an
 * in-memory Postgres (PGlite) migrated with the real SQL migrations, and
 * captures outgoing email instead of sending it.
 */
import { createHmac, randomInt } from "node:crypto";
import { expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../db/schema.js";

export const APP_URL = "http://localhost:5173";

export function configureTestEnv(extra: Record<string, string> = {}) {
  Object.assign(process.env, {
    NODE_ENV: "test",
    BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-1234",
    BETTER_AUTH_URL: APP_URL,
    DATABASE_URL: "postgres://unused",
    ADMIN_EMAILS: "admin@example.com",
    ...extra,
  });
}

export async function createTestDatabase() {
  const client = new PGlite();
  const database = drizzle({ client, schema });
  await migrate(database, { migrationsFolder: "./drizzle" });
  return { client, database };
}

export interface SentEmail {
  to: string;
  subject: string;
  text: string;
}

/** Pulls the first URL out of an email body. */
export function linkFrom(email: SentEmail | undefined): string {
  const match = email?.text.match(/https?:\/\/\S+/);
  if (!match) throw new Error(`No link in email: ${email?.subject}`);
  return match[0];
}

type Fetcher = (request: Request) => Response | Promise<Response>;

/** A tiny browser: keeps cookies and sends the app's Origin header. */
export class Browser {
  private cookies = new Map<string, string>();
  private readonly fetcher: Fetcher;
  /** Each browser gets its own client IP, as rate limits are per IP. */
  readonly ip: string;

  constructor(fetcher: Fetcher, ip?: string) {
    this.fetcher = fetcher;
    this.ip =
      ip ??
      `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  }

  async request(path: string, init: RequestInit & { json?: unknown } = {}) {
    const headers = new Headers(init.headers);
    if (!headers.has("origin")) headers.set("origin", APP_URL);
    headers.set("x-real-ip", this.ip);
    if (this.cookies.size) {
      headers.set(
        "cookie",
        [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      );
    }
    let body = init.body;
    if (init.json !== undefined) {
      headers.set("content-type", "application/json");
      body = JSON.stringify(init.json);
    }
    const url = path.startsWith("http") ? path : `${APP_URL}${path}`;
    const response = await this.fetcher(
      new Request(url, { ...init, headers, body, redirect: "manual" }),
    );
    for (const cookie of response.headers.getSetCookie()) {
      const [pair, ...attributes] = cookie.split(";");
      const index = pair.indexOf("=");
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      const expired = attributes.some((a) =>
        /^\s*max-age=0\s*$/i.test(a),
      );
      if (expired || value === "") this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    return response;
  }

  hasCookie(fragment: string) {
    return [...this.cookies.keys()].some((name) => name.includes(fragment));
  }

  clearCookies() {
    this.cookies.clear();
  }
}

/** RFC 6238 TOTP code (SHA-1, 6 digits, 30 s) from a base32 secret. */
export function totp(secretBase32: string, now = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = secretBase32.replace(/=+$/, "").toUpperCase();
  let bits = "";
  for (const char of clean) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 1000 / 30)));
  const hmac = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

/** Shared helpers for tests that need signed-in users. */
export function authHelpers(fetcher: Fetcher, sent: SentEmail[]) {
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

  return { newBrowser, lastEmailTo, signedInUser };
}
