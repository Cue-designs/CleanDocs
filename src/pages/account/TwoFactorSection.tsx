import { Copy, Download, ShieldCheck, ShieldOff } from "lucide-react";
import QRCode from "qrcode";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import PasswordField from "../../components/PasswordField";
import { Alert, Button, Card, Field } from "../../components/ui";
import { authClient, authErrorMessage } from "../../lib/auth-client";
import { downloadText } from "../../lib/download";

interface Setup {
  totpURI: string;
  backupCodes: string[];
  qr: string;
}

function BackupCodes({ codes }: { codes: string[] }) {
  const text = codes.join("\n");
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/40 p-4">
      <p className="text-sm font-semibold text-zinc-200">Backup codes</p>
      <p className="mt-1 text-xs text-zinc-500">
        Each code works once if you lose your authenticator. Store them somewhere safe. They won't be
        shown again.
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-1.5 font-mono text-sm text-zinc-200">
        {codes.map((code) => (
          <li key={code} className="rounded bg-zinc-950 px-2 py-1">
            {code}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button
          variant="secondary"
          icon={Copy}
          className="!py-1.5 text-xs"
          onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Codes copied"))}
        >
          Copy
        </Button>
        <Button
          variant="secondary"
          icon={Download}
          className="!py-1.5 text-xs"
          onClick={() => downloadText("cleandocs-backup-codes.txt", `${text}\n`)}
        >
          Download
        </Button>
      </div>
    </div>
  );
}

export default function TwoFactorSection({
  enabled,
  hasPassword,
}: {
  enabled: boolean;
  hasPassword: boolean;
}) {
  const [password, setPassword] = useState("");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [freshCodes, setFreshCodes] = useState<string[] | null>(null);
  // Reflects changes made here until the session refreshes.
  const [override, setIsEnabled] = useState<boolean | null>(null);
  const isEnabled = override ?? enabled;

  const passwordBody = hasPassword ? { password } : {};

  const start = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    const { data, error } = await authClient.twoFactor.enable({
      ...passwordBody,
      method: "totp",
      issuer: "CleanDocs",
    } as { password: string; method: "totp"; issuer: string });
    if (error || !data || data.method !== "totp") {
      setBusy(false);
      toast.error(error?.code === "INVALID_PASSWORD" ? "That password isn't right." : authErrorMessage(error));
      return;
    }
    const qr = await QRCode.toDataURL(data.totpURI, { margin: 1, width: 192 });
    setSetup({ totpURI: data.totpURI, backupCodes: data.backupCodes, qr });
    setBusy(false);
  };

  const confirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await authClient.twoFactor.verifyTotp({ code: code.replace(/\s+/g, "") });
    setBusy(false);
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    toast.success("Two-factor authentication is on");
    setFreshCodes(setup?.backupCodes ?? null);
    setSetup(null);
    setCode("");
    setPassword("");
    setIsEnabled(true);
  };

  const disable = async () => {
    setBusy(true);
    const { error } = await authClient.twoFactor.disable(passwordBody as { password: string });
    setBusy(false);
    if (error) {
      toast.error(error.code === "INVALID_PASSWORD" ? "That password isn't right." : authErrorMessage(error));
      return;
    }
    toast.success("Two-factor authentication is off");
    setPassword("");
    setFreshCodes(null);
    setIsEnabled(false);
  };

  const regenerate = async () => {
    setBusy(true);
    const { data, error } = await authClient.twoFactor.generateBackupCodes(passwordBody as { password: string });
    setBusy(false);
    if (error || !data) {
      toast.error(authErrorMessage(error));
      return;
    }
    setFreshCodes(data.backupCodes);
    setPassword("");
    toast.success("New backup codes created. The old ones no longer work.");
  };

  const secret = setup ? new URL(setup.totpURI).searchParams.get("secret") : null;

  return (
    <Card>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">Two-factor authentication</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Ask for a code from an authenticator app (1Password, Google Authenticator, Authy…) each
            time you sign in, including with Google.
          </p>
        </div>
        <span
          className={`flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold ${
            isEnabled
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-zinc-700 bg-zinc-800 text-zinc-400"
          }`}
        >
          {isEnabled ? <ShieldCheck size={13} /> : <ShieldOff size={13} />}
          {isEnabled ? "On" : "Off"}
        </span>
      </div>

      <div className="mt-5 space-y-4">
        {freshCodes && <BackupCodes codes={freshCodes} />}

        {setup ? (
          <form onSubmit={confirm} className="space-y-4">
            <div className="flex flex-wrap items-center gap-5">
              <img src={setup.qr} alt="QR code for your authenticator app" width={192} height={192} className="rounded-lg bg-white p-1" />
              <div className="min-w-0 flex-1 space-y-2 text-sm text-zinc-400">
                <p>1. Scan the QR code with your authenticator app.</p>
                <p>
                  Can't scan? Enter this key:{" "}
                  <code className="break-all rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-xs text-zinc-200">{secret}</code>
                </p>
                <p>2. Enter the 6-digit code it shows.</p>
              </div>
            </div>
            <Field
              label="Code from your app"
              name="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123 456"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              maxLength={7}
              required
              autoFocus
            />
            <div className="flex gap-3">
              <Button type="submit" loading={busy}>
                Turn on 2FA
              </Button>
              <Button variant="ghost" onClick={() => setSetup(null)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : isEnabled ? (
          <div className="space-y-4">
            {hasPassword && (
              <PasswordField label="Confirm with your password" name="2fa-password" value={password} onChange={setPassword} autoComplete="current-password" required={false} />
            )}
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={regenerate} loading={busy} disabled={hasPassword && !password}>
                New backup codes
              </Button>
              <Button variant="danger" onClick={disable} loading={busy} disabled={hasPassword && !password}>
                Turn off 2FA
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={start} className="space-y-4">
            {hasPassword ? (
              <PasswordField label="Confirm with your password" name="2fa-password" value={password} onChange={setPassword} autoComplete="current-password" />
            ) : (
              <Alert tone="info">You signed up with Google, so no password is needed. If this fails, sign out and back in, then try again.</Alert>
            )}
            <Button type="submit" icon={ShieldCheck} loading={busy}>
              Set up 2FA
            </Button>
          </form>
        )}
      </div>
    </Card>
  );
}
