import { Shield } from "lucide-react";
import { useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { Link, useSearchParams } from "react-router-dom";
import AppHeader from "../components/AppHeader";
import { FullPageSpinner } from "../components/ui";
import { api, errorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { useConfig } from "../lib/config";
import { useMe } from "../lib/me";
import BillingSection from "./account/BillingSection";
import DangerZone from "./account/DangerZone";
import ProfileSection from "./account/ProfileSection";
import SessionsSection from "./account/SessionsSection";
import SignInMethodsSection from "./account/SignInMethodsSection";
import TwoFactorSection from "./account/TwoFactorSection";

export default function Account() {
  const { data: session } = useSession();
  const { me, refresh } = useMe();
  const config = useConfig();
  const [params, setParams] = useSearchParams();
  const handledCheckout = useRef(false);

  useEffect(() => {
    document.title = "Account · CleanDocs";
  }, []);

  // Back from Stripe Checkout: confirm the subscription right away.
  useEffect(() => {
    const sessionId = params.get("session_id");
    if (params.get("checkout") !== "success" || !sessionId || handledCheckout.current) return;
    handledCheckout.current = true;
    api<{ plan: string }>("/billing/sync", { method: "POST", json: { sessionId } })
      .then(({ plan }) => {
        if (plan === "pro") toast.success("Welcome to Pro! Thanks for supporting CleanDocs.");
        else toast("Payment received. Your plan will update in a moment.");
      })
      .catch((error: unknown) => toast.error(errorMessage(error)))
      .finally(() => {
        refresh();
        setParams({}, { replace: true });
      });
  }, [params, refresh, setParams]);

  if (!session || !me) return <FullPageSpinner />;
  const user = session.user;

  return (
    <div className="min-h-screen bg-zinc-950 font-sans text-zinc-100">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-6 px-5 py-10 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Account settings</h1>
            <p className="mt-1 text-sm text-zinc-400">Manage your profile, plan and security.</p>
          </div>
          {me.isAdmin && (
            <Link to="/admin" className="flex items-center gap-1.5 text-sm font-semibold text-emerald-400 hover:text-emerald-300">
              <Shield size={15} /> Admin
            </Link>
          )}
        </div>
        <ProfileSection key={user.name} name={user.name} email={user.email} emailVerified={user.emailVerified} />
        <BillingSection me={me} billingEnabled={config?.billingEnabled ?? false} />
        <SignInMethodsSection email={user.email} hasPassword={me.hasPassword} />
        <TwoFactorSection enabled={Boolean(user.twoFactorEnabled)} hasPassword={me.hasPassword} />
        <SessionsSection currentToken={session.session.token} />
        <DangerZone email={user.email} />
      </main>
    </div>
  );
}
