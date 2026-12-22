/**
 * Plan limits and prices, shared by the API (enforcement) and the React app
 * (display). Keep the prices in sync with the prices you create in Stripe.
 */

export type PlanId = "free" | "pro";
export type BillingInterval = "month" | "year";

export interface PlanLimits {
  /** Maximum number of saved docs; `null` means unlimited. */
  maxDocs: number | null;
  /** Maximum size of one saved doc's JSON, in bytes (UTF-8). */
  maxDocBytes: number;
  /** Markdown export and file downloads. */
  exports: boolean;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: { maxDocs: 10, maxDocBytes: 100_000, exports: false },
  pro: { maxDocs: null, maxDocBytes: 1_000_000, exports: true },
};

/** Display prices in USD. Stripe is the source of truth for what is charged. */
export const PRO_PRICES: Record<BillingInterval, number> = {
  month: 2,
  year: 19,
};

export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 100) / 10} KB`;
  return `${Math.round(bytes / 100_000) / 10} MB`;
}

/** UTF-8 byte length, matching how the API measures doc size. */
export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}
