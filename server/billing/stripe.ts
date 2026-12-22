import Stripe from "stripe";
import { ConfigError, env } from "../env.js";

let client: Stripe | undefined;

export function isBillingEnabled(): boolean {
  return env().stripe !== null;
}

/** Returns the Stripe client, or throws if Stripe isn't configured. */
export function stripe(): Stripe {
  const config = env().stripe;
  if (!config) {
    throw new ConfigError(
      "Stripe is not configured. Set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_PRO_MONTHLY and STRIPE_PRICE_PRO_YEARLY.",
    );
  }
  client ??= new Stripe(config.secretKey, {
    appInfo: { name: "CleanDocs" },
    maxNetworkRetries: 2,
  });
  return client;
}

/** Maps a configured Stripe price to its billing interval. */
export function intervalForPrice(priceId: string | null | undefined) {
  const config = env().stripe;
  if (!config || !priceId) return null;
  if (priceId === config.priceMonthly) return "month" as const;
  if (priceId === config.priceYearly) return "year" as const;
  return null;
}
