import { CreditCard, Sparkles } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { formatBytes } from "../../../shared/plans";
import { Button, Card } from "../../components/ui";
import { api, errorMessage } from "../../lib/api";
import type { Me } from "../../lib/types";

function formatDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "long" });
}

export default function BillingSection({ me, billingEnabled }: { me: Me; billingEnabled: boolean }) {
  const [opening, setOpening] = useState(false);
  const subscription = me.subscription;
  const isPro = me.plan === "pro";
  const periodEnd = formatDate(subscription?.currentPeriodEnd ?? null);

  const openPortal = async () => {
    setOpening(true);
    try {
      const { url } = await api<{ url: string }>("/billing/portal", { method: "POST", json: {} });
      window.location.assign(url);
    } catch (error) {
      toast.error(errorMessage(error));
      setOpening(false);
    }
  };

  let status: string;
  if (!isPro) {
    status = "You're on the free plan.";
  } else if (subscription?.status === "past_due") {
    status = "Your last payment failed. Update your card to keep Pro.";
  } else if (subscription?.cancelAtPeriodEnd) {
    status = periodEnd ? `Pro ends on ${periodEnd}. You won't be charged again.` : "Pro is set to cancel.";
  } else {
    status = periodEnd
      ? `Renews ${subscription?.interval === "year" ? "yearly" : "monthly"} on ${periodEnd}.`
      : "Pro is active.";
  }

  const docsLimit = me.limits.maxDocs;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Plan and billing</h2>
          <p className={`mt-1 text-sm ${subscription?.status === "past_due" ? "text-amber-300" : "text-zinc-400"}`}>
            {status}
          </p>
        </div>
        <span
          className={`rounded-md border px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${
            isPro
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-zinc-700 bg-zinc-800 text-zinc-300"
          }`}
        >
          {isPro ? "Pro" : "Free"}
        </span>
      </div>

      <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/30 px-4 py-3">
          <dt className="text-xs text-zinc-500">Saved docs</dt>
          <dd className="mt-1 font-semibold text-zinc-100">
            {me.usage.docs}
            {docsLimit !== null && <span className="font-normal text-zinc-500"> / {docsLimit}</span>}
          </dd>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/30 px-4 py-3">
          <dt className="text-xs text-zinc-500">Max doc size</dt>
          <dd className="mt-1 font-semibold text-zinc-100">{formatBytes(me.limits.maxDocBytes)}</dd>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-zinc-900/30 px-4 py-3">
          <dt className="text-xs text-zinc-500">Exports</dt>
          <dd className="mt-1 font-semibold text-zinc-100">{me.limits.exports ? "Markdown and files" : "Copy only"}</dd>
        </div>
      </dl>

      <div className="mt-5 flex flex-wrap gap-3">
        {subscription ? (
          <Button variant="secondary" icon={CreditCard} onClick={openPortal} loading={opening} disabled={!billingEnabled}>
            Manage billing
          </Button>
        ) : null}
        {!isPro && (
          <Link
            to="/pricing"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-bold text-zinc-950 hover:bg-emerald-400"
          >
            <Sparkles size={15} /> Upgrade to Pro
          </Link>
        )}
      </div>
      {subscription && (
        <p className="mt-3 text-xs text-zinc-500">
          Change plan, update your card, download invoices or cancel in Stripe's secure portal.
        </p>
      )}
    </Card>
  );
}
