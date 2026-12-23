import { MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout from "../../components/AuthLayout";
import { Button } from "../../components/ui";
import { authClient, authErrorMessage, safeRedirect } from "../../lib/auth-client";

const COOLDOWN_SECONDS = 60;

/** Shown after sign-up: explains the verification email and allows a resend. */
export default function CheckEmail() {
  const [params] = useSearchParams();
  const email = params.get("email") ?? "";
  const redirectTo = safeRedirect(params.get("redirect"));
  const [cooldown, setCooldown] = useState(0);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const resend = async () => {
    if (!email) return;
    setSending(true);
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: redirectTo });
    setSending(false);
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    toast.success("Verification email sent.");
    setCooldown(COOLDOWN_SECONDS);
  };

  return (
    <AuthLayout
      title="Check your email"
      footer={
        <Link to="/signin" className="font-semibold text-emerald-400 hover:text-emerald-300">
          Back to sign in
        </Link>
      }
    >
      <div className="space-y-4 text-sm leading-relaxed text-zinc-300">
        <span className="grid h-12 w-12 place-items-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
          <MailCheck size={22} />
        </span>
        <p>
          We sent a verification link to{" "}
          {email ? <strong className="text-white">{email}</strong> : "your email address"}. Open it to
          activate your account. You'll be signed in automatically.
        </p>
        <p className="text-zinc-500">
          The link expires in 24 hours. If you can't find the email, check your spam folder.
        </p>
        {email && (
          <Button variant="secondary" className="w-full" onClick={resend} loading={sending} disabled={cooldown > 0}>
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend verification email"}
          </Button>
        )}
      </div>
    </AuthLayout>
  );
}
