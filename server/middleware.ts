import { createMiddleware } from "hono/factory";
import { auth } from "./auth/index.js";
import { env } from "./env.js";
import { ApiError, type AppEnv } from "./http.js";
import { log } from "./log.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Logs one line per request: method, path (no query string), status, time. */
export const requestLog = createMiddleware(async (c, next) => {
  const started = performance.now();
  await next();
  if (c.req.path === "/api/health") return;
  log.info("request", {
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    ms: Math.round(performance.now() - started),
  });
});

/** Stops caches from storing API responses unless a route opts in. */
export const noStore = createMiddleware(async (c, next) => {
  await next();
  if (!c.res.headers.has("Cache-Control")) {
    c.header("Cache-Control", "no-store");
  }
});

/**
 * CSRF protection for the app's own JSON API: state-changing requests must
 * come from the app's origin. Better Auth checks origins itself, and the
 * Stripe webhook is authenticated by its signature, so both are skipped.
 */
export const sameOriginOnly = createMiddleware(async (c, next) => {
  if (SAFE_METHODS.has(c.req.method)) return next();
  const path = c.req.path;
  if (path.startsWith("/api/auth/") || path === "/api/stripe/webhook") {
    return next();
  }
  const allowed = new URL(env().appUrl).origin;
  const origin = c.req.header("origin");
  const fetchSite = c.req.header("sec-fetch-site");
  if (origin === allowed || (!origin && fetchSite === "same-origin")) {
    return next();
  }
  throw new ApiError(403, "FORBIDDEN_ORIGIN", "Cross-site request blocked.");
});

/** Requires a signed-in, non-banned user and stores the session. */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const session = await auth().api.getSession({ headers: c.req.raw.headers });
  if (!session) {
    throw new ApiError(401, "UNAUTHORIZED", "Sign in to continue.");
  }
  if (session.user.banned) {
    throw new ApiError(403, "BANNED_USER", "This account has been suspended.");
  }
  c.set("session", session);
  await next();
});

export function isAdminUser(user: { email: string; emailVerified: boolean }) {
  return user.emailVerified && env().adminEmails.has(user.email.toLowerCase());
}

/** Requires a signed-in user whose verified email is listed in ADMIN_EMAILS. */
export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  const session = c.get("session");
  if (!session || !isAdminUser(session.user)) {
    throw new ApiError(404, "NOT_FOUND", "Not found.");
  }
  await next();
});
