import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Loader2,
  LockKeyhole,
  Sparkles,
  TerminalSquare,
} from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PRO_PRICES } from "../../shared/plans";
import UserMenu from "../components/UserMenu";
import { api, errorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { useConfig } from "../lib/config";
import { useMe } from "../lib/me";

const YEARLY_SAVING = Math.round((1 - PRO_PRICES.year / (PRO_PRICES.month * 12)) * 100);

const FREE_FEATURES = [
  "Nested TypeScript types from any JSON",
  "Field explorer with editable descriptions",
  "Save up to 10 docs, 100 KB each",
  "Public read-only share links",
  "Copy TypeScript to your clipboard",
];

const PRO_FEATURES = [
  "Everything in Free",
  "Unlimited saved docs",
  "Docs up to 1 MB each",
  "Markdown table export",
  "Download as .ts, .md and .json",
];

const FAQ = [
  {
    q: "Can I cancel any time?",
    a: "Yes. Cancel from your account page in a couple of clicks. Pro stays active until the end of the period you paid for, and you won't be charged again.",
  },
  {
    q: "What happens to my docs if I go back to Free?",
    a: "Nothing is deleted. Your 10 oldest docs stay editable; any others become read-only until you upgrade again or delete some.",
  },
  {
    q: "Do I need an account to use CleanDocs?",
    a: "No. The workspace is free without an account and runs entirely in your browser. An account lets you save and share docs.",
  },
  {
    q: "How are payments handled?",
    a: "Payments go through Stripe. CleanDocs never sees or stores your card details. Stripe emails your receipts.",
  },
];

export default function Pricing() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data: session } = useSession();
  const { me } = useMe();
  const config = useConfig();
  const [annualBilling, setAnnualBilling] = useState(false);
  const [busy, setBusy] = useState(false);

  const isPro = me?.plan === "pro";
  const billingEnabled = config?.billingEnabled ?? false;

  useEffect(() => {
    document.title = "Pricing · CleanDocs";
    if (params.get("checkout") === "cancelled") {
      toast("Checkout cancelled. You haven't been charged.", { id: "checkout-cancelled" });
    }
  }, [params]);

  const startCheckout = async () => {
    if (!session) {
      navigate(`/signup?redirect=${encodeURIComponent("/pricing")}`);
      return;
    }
    setBusy(true);
    try {
      const path = isPro ? "/billing/portal" : "/billing/checkout";
      const { url } = await api<{ url: string }>(path, {
        method: "POST",
        json: isPro ? {} : { interval: annualBilling ? "year" : "month" },
      });
      window.location.assign(url);
    } catch (error) {
      toast.error(errorMessage(error));
      setBusy(false);
    }
  };

  const monthlyEquivalent = (PRO_PRICES.year / 12).toFixed(2);
  const proAction = !billingEnabled
    ? "Coming soon"
    : isPro
      ? "Manage your plan"
      : session
        ? "Upgrade to Pro"
        : "Sign up for Pro";

  return (
    <div className="pricing-shell min-h-screen">
      <header className="pricing-nav">
        <Link to="/" className="pricing-brand" aria-label="CleanDocs home">
          <span className="pricing-brand-icon">
            <TerminalSquare size={18} />
          </span>
          CleanDocs
        </Link>
        <nav aria-label="Main navigation">
          <Link to="/#workflow">How it works</Link>
          <Link to="/workspace">Workspace</Link>
        </nav>
        <div className="flex items-center gap-4">
          <UserMenu tone="light" />
          <Link to="/workspace" className="pricing-nav-cta">
            Open workspace <ArrowUpRight size={15} />
          </Link>
        </div>
      </header>

      <main className="pricing-main">
        <section className="pricing-intro">
          <div className="pricing-overline">
            <span /> CLEAN, CLEAR, NO SURPRISES
          </div>
          <h1>
            Plans for clearer
            <br />
            <span>API documentation.</span>
          </h1>
          <p>Free for everyday API work. Pro when your catalog grows.</p>
        </section>

        <div className="billing-control" role="group" aria-label="Billing period">
          <button
            type="button"
            aria-pressed={!annualBilling}
            className={!annualBilling ? "selected" : ""}
            onClick={() => setAnnualBilling(false)}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={annualBilling}
            className={annualBilling ? "selected" : ""}
            onClick={() => setAnnualBilling(true)}
          >
            Yearly <span>Save {YEARLY_SAVING}%</span>
          </button>
        </div>

        <section className="plan-grid plan-grid-two" aria-label="Plans">
          <article className="plan-card" style={{ "--plan-index": 0 } as CSSProperties}>
            <div className="plan-heading">
              <span className="plan-icon">
                <Sparkles size={17} />
              </span>
              <h2>Free</h2>
            </div>
            <p className="plan-description">Everything you need for individual API work.</p>
            <div className="plan-price">
              <strong>$0</strong>
              <span>forever</span>
            </div>
            <button
              type="button"
              className="plan-action"
              onClick={() => navigate(session ? "/workspace" : "/signup")}
            >
              {session ? (isPro ? "Open workspace" : "Your current plan") : "Start for free"}{" "}
              <ArrowRight size={15} />
            </button>
            <div className="plan-includes">WHAT'S INCLUDED</div>
            <ul className="plan-features">
              {FREE_FEATURES.map((feature) => (
                <li key={feature}>
                  <Check size={15} /> <span>{feature}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="plan-card plan-featured" style={{ "--plan-index": 1 } as CSSProperties}>
            <span className="plan-badge">{isPro ? "YOUR PLAN" : "MOST POPULAR"}</span>
            <div className="plan-heading">
              <span className="plan-icon">
                <TerminalSquare size={17} />
              </span>
              <h2>Pro</h2>
            </div>
            <p className="plan-description">More room for your growing API catalog.</p>
            <div className="plan-price">
              <strong>${annualBilling ? PRO_PRICES.year : PRO_PRICES.month}</strong>
              <span>{annualBilling ? "/ year" : "/ month"}</span>
            </div>
            <p className="plan-billing-note">
              {annualBilling
                ? `$${monthlyEquivalent}/mo, billed yearly`
                : "Billed monthly · cancel any time"}
            </p>
            <button
              type="button"
              className="plan-action plan-action-primary"
              onClick={startCheckout}
              disabled={busy || !billingEnabled}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : null}
              {proAction} {!busy && <ArrowRight size={15} />}
            </button>
            <div className="plan-includes">WHAT'S INCLUDED</div>
            <ul className="plan-features">
              {PRO_FEATURES.map((feature) => (
                <li key={feature}>
                  <Check size={15} /> <span>{feature}</span>
                </li>
              ))}
            </ul>
          </article>
        </section>

        <p className="pricing-footnote">
          <LockKeyhole size={12} className="mr-1 inline" /> Secure checkout by Stripe. Prices in USD;
          taxes may apply.
        </p>

        <section className="mx-auto mt-14 w-full max-w-3xl" aria-labelledby="faq-title">
          <h2 id="faq-title" className="mb-5 text-center text-xl font-bold text-[#142d2a]">
            Questions
          </h2>
          <div className="divide-y divide-[#142d2a]/10 rounded-2xl border border-[#142d2a]/10 bg-white/60">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group px-5 py-4">
                <summary className="cursor-pointer list-none font-semibold text-[#142d2a] marker:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {q}
                    <span className="text-[#11745d] transition-transform group-open:rotate-45">+</span>
                  </span>
                </summary>
                <p className="mt-2 text-sm leading-relaxed text-[#58716d]">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="pricing-footer">
        <Link to="/" className="pricing-footer-brand">
          <TerminalSquare size={16} /> CleanDocs
        </Link>
        <span>
          <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link>
        </span>
        <Link to="/" className="pricing-footer-home">
          <ArrowLeft size={14} /> Back to home
        </Link>
      </footer>
    </div>
  );
}
