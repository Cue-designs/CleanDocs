import { KeyRound, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../components/AuthLayout";
import { Alert, Button, Field } from "../../components/ui";
import { authClient, authErrorMessage, safeRedirect, takeReturnTo } from "../../lib/auth-client";

/** Second sign-in step for accounts with two-factor authentication on. */
export default function TwoFactor() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [redirectTo] = useState(() => safeRedirect(params.get("redirect") ?? takeReturnTo()));
  const [mode, setMode] = useState<"totp" | "backup">("totp");
  const [code, setCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const value = code.replace(/\s+/g, "");
    const { error: verifyError } =
      mode === "totp"
        ? await authClient.twoFactor.verifyTotp({ code: value, trustDevice })
        : await authClient.twoFactor.verifyBackupCode({ code: value, trustDevice });
    setLoading(false);
    if (verifyError) {
      if (verifyError.code === "INVALID_TWO_FACTOR_COOKIE") {
        setError("This sign-in attempt expired. Sign in again.");
      } else {
        setError(authErrorMessage(verifyError));
      }
      return;
    }
    navigate(redirectTo, { replace: true });
  };

  return (
    <AuthLayout
      title="Two-factor authentication"
      subtitle={
        mode === "totp"
          ? "Enter the 6-digit code from your authenticator app."
          : "Enter one of the backup codes you saved when you turned on 2FA."
      }
      footer={
        <Link to="/signin" className="font-semibold text-emerald-400 hover:text-emerald-300">
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <Field
          key={mode}
          label={mode === "totp" ? "Authentication code" : "Backup code"}
          name="code"
          icon={mode === "totp" ? ShieldCheck : KeyRound}
          inputMode={mode === "totp" ? "numeric" : "text"}
          autoComplete="one-time-code"
          placeholder={mode === "totp" ? "123 456" : "xxxxx-xxxxx"}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          maxLength={mode === "totp" ? 7 : 32}
          required
          autoFocus
        />
        <label className="flex items-center gap-2.5 text-sm text-zinc-400">
          <input
            type="checkbox"
            checked={trustDevice}
            onChange={(event) => setTrustDevice(event.target.checked)}
            className="h-4 w-4 accent-emerald-500"
          />
          Trust this device for 30 days
        </label>
        <Button type="submit" loading={loading} className="w-full py-3">
          Verify
        </Button>
        <button
          type="button"
          className="w-full text-center text-xs font-semibold text-emerald-400 hover:text-emerald-300"
          onClick={() => {
            setMode(mode === "totp" ? "backup" : "totp");
            setCode("");
            setError(null);
          }}
        >
          {mode === "totp" ? "Use a backup code instead" : "Use your authenticator app instead"}
        </button>
      </form>
    </AuthLayout>
  );
}
