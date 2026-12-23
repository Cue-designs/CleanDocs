import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { PLAN_LIMITS, PRO_PRICES } from "../shared/plans.js";
import { auth } from "./auth/index.js";
import { isBillingEnabled } from "./billing/stripe.js";
import { ConfigError, env } from "./env.js";
import { ApiError, errorBody, type AppEnv } from "./http.js";
import { log } from "./log.js";
import { noStore, requestLog, sameOriginOnly } from "./middleware.js";
import { adminRoutes } from "./routes/admin.js";
import { billingRoutes, stripeWebhookRoutes } from "./routes/billing.js";
import { docsRoutes } from "./routes/docs.js";
import { meRoutes } from "./routes/me.js";
import { shareRoutes } from "./routes/share.js";

const KB = 1024;

function tooLarge() {
  return Response.json(
    errorBody("PAYLOAD_TOO_LARGE", "The request body is too large."),
    { status: 413 },
  );
}

export function createApp() {
  const app = new Hono<AppEnv>().basePath("/api");

  app.use("*", requestLog);
  app.use(
    "*",
    secureHeaders({
      crossOriginResourcePolicy: "same-origin",
      referrerPolicy: "strict-origin-when-cross-origin",
    }),
  );
  app.use("*", noStore);
  app.use("*", sameOriginOnly);

  // Saved docs carry up to 1 MB of JSON, which grows when embedded in a
  // JSON request body; everything else stays small.
  app.use("/docs/*", bodyLimit({ maxSize: 4 * KB * KB, onError: tooLarge }));
  app.use("/docs", bodyLimit({ maxSize: 4 * KB * KB, onError: tooLarge }));
  app.use("/stripe/*", bodyLimit({ maxSize: 512 * KB, onError: tooLarge }));
  app.use("/auth/*", bodyLimit({ maxSize: 64 * KB, onError: tooLarge }));

  app.on(["GET", "POST"], "/auth/*", (c) => auth().handler(c.req.raw));

  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/config", (c) => {
    const config = env();
    c.header("Cache-Control", "public, max-age=300");
    return c.json({
      googleEnabled: config.google !== null,
      billingEnabled: isBillingEnabled(),
      contactEmail: config.contactEmail ?? null,
      prices: PRO_PRICES,
      limits: PLAN_LIMITS,
    });
  });

  app.route("/me", meRoutes);
  app.route("/docs", docsRoutes);
  app.route("/share", shareRoutes);
  app.route("/billing", billingRoutes);
  app.route("/stripe", stripeWebhookRoutes);
  app.route("/admin", adminRoutes);

  app.notFound((c) => c.json(errorBody("NOT_FOUND", "Not found."), 404));

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json(errorBody(error.code, error.message), error.status);
    }
    if (error instanceof HTTPException) {
      return error.res ?? c.json(errorBody("HTTP_ERROR", error.message), error.status);
    }
    if (error instanceof ConfigError) {
      log.error("configuration error", error, { path: c.req.path });
      return c.json(
        errorBody("NOT_CONFIGURED", "This feature isn't configured on the server yet."),
        503,
      );
    }
    log.error("unhandled error", error, { method: c.req.method, path: c.req.path });
    return c.json(errorBody("INTERNAL_ERROR", "Something went wrong. Please try again."), 500);
  });

  return app;
}

export const app = createApp();
export type App = typeof app;
