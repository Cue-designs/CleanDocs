import { z } from "zod";

const optional = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  DATABASE_URL: optional,
  BETTER_AUTH_SECRET: optional,
  BETTER_AUTH_URL: optional,
  VERCEL_PROJECT_PRODUCTION_URL: optional,
  GOOGLE_CLIENT_ID: optional,
  GOOGLE_CLIENT_SECRET: optional,
  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,
  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  STRIPE_PRICE_PRO_MONTHLY: optional,
  STRIPE_PRICE_PRO_YEARLY: optional,
  ADMIN_EMAILS: optional,
  CONTACT_EMAIL: optional,
});

export interface Env {
  isProduction: boolean;
  /** Public origin of the app, e.g. https://cleandocs.example (no trailing slash). */
  appUrl: string;
  databaseUrl: string | undefined;
  authSecret: string | undefined;
  google: { clientId: string; clientSecret: string } | null;
  email: { resendApiKey: string | undefined; from: string };
  stripe: {
    secretKey: string;
    webhookSecret: string;
    priceMonthly: string;
    priceYearly: string;
  } | null;
  adminEmails: Set<string>;
  contactEmail: string | undefined;
}

let cached: Env | undefined;

function resolveAppUrl(raw: z.infer<typeof schema>): string {
  const url =
    raw.BETTER_AUTH_URL ??
    (raw.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${raw.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:5173");
  return url.replace(/\/+$/, "");
}

/** Reads and validates environment variables once, on first use. */
export function env(): Env {
  if (cached) return cached;
  const raw = schema.parse(process.env);
  const isProduction = raw.NODE_ENV === "production";

  const stripeValues = [
    raw.STRIPE_SECRET_KEY,
    raw.STRIPE_WEBHOOK_SECRET,
    raw.STRIPE_PRICE_PRO_MONTHLY,
    raw.STRIPE_PRICE_PRO_YEARLY,
  ];

  cached = {
    isProduction,
    appUrl: resolveAppUrl(raw),
    databaseUrl: raw.DATABASE_URL,
    authSecret: raw.BETTER_AUTH_SECRET,
    google:
      raw.GOOGLE_CLIENT_ID && raw.GOOGLE_CLIENT_SECRET
        ? {
            clientId: raw.GOOGLE_CLIENT_ID,
            clientSecret: raw.GOOGLE_CLIENT_SECRET,
          }
        : null,
    email: {
      resendApiKey: raw.RESEND_API_KEY,
      from: raw.EMAIL_FROM ?? "CleanDocs <onboarding@resend.dev>",
    },
    stripe: stripeValues.every(Boolean)
      ? {
          secretKey: raw.STRIPE_SECRET_KEY!,
          webhookSecret: raw.STRIPE_WEBHOOK_SECRET!,
          priceMonthly: raw.STRIPE_PRICE_PRO_MONTHLY!,
          priceYearly: raw.STRIPE_PRICE_PRO_YEARLY!,
        }
      : null,
    adminEmails: new Set(
      (raw.ADMIN_EMAILS ?? "")
        .split(",")
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
    contactEmail: raw.CONTACT_EMAIL,
  };
  return cached;
}

/** Returns a required value or throws a clear configuration error. */
export function requireEnv<T>(value: T | undefined | null, name: string): T {
  if (value === undefined || value === null || value === "") {
    throw new ConfigError(`${name} is not set. Add it to your environment.`);
  }
  return value;
}

export class ConfigError extends Error {
  override name = "ConfigError";
}

/** Test helper: forget the cached env so the next call re-reads it. */
export function resetEnvCache() {
  cached = undefined;
}
