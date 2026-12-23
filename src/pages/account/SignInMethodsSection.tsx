import { KeyRound, Link2, Unlink } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import PasswordField from "../../components/PasswordField";
import { Button, Card, Spinner } from "../../components/ui";
import { authClient, authErrorMessage } from "../../lib/auth-client";
import { useConfig } from "../../lib/config";

interface Account {
  providerId: string;
  accountId: string;
}

function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (next.length < 8) {
      toast.error("Use at least 8 characters.");
      return;
    }
    setSaving(true);
    const { error } = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    setSaving(false);
    if (error) {
      toast.error(
        error.code === "INVALID_PASSWORD" ? "Your current password isn't right." : authErrorMessage(error),
      );
      return;
    }
    setCurrent("");
    setNext("");
    toast.success("Password changed. Other devices were signed out.");
  };

  return (
    <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
      <PasswordField label="Current password" name="current-password" value={current} onChange={setCurrent} autoComplete="current-password" />
      <PasswordField label="New password" name="new-password" value={next} onChange={setNext} autoComplete="new-password" showStrength />
      <div className="sm:col-span-2">
        <Button type="submit" variant="secondary" loading={saving} disabled={!current || !next}>
          Change password
        </Button>
      </div>
    </form>
  );
}

export default function SignInMethodsSection({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const config = useConfig();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    authClient.listAccounts().then(({ data }) => {
      if (active) setAccounts((data ?? []).map((a) => ({ providerId: a.providerId, accountId: a.accountId })));
    });
    return () => {
      active = false;
    };
  }, [version]);

  const google = accounts?.find((account) => account.providerId === "google");

  const linkGoogle = async () => {
    setBusy(true);
    const { error } = await authClient.linkSocial({ provider: "google", callbackURL: "/account" });
    if (error) {
      setBusy(false);
      toast.error(authErrorMessage(error));
    }
  };

  const unlinkGoogle = async () => {
    if (!google) return;
    setBusy(true);
    const { error } = await authClient.unlinkAccount({ accountId: google.accountId });
    setBusy(false);
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    toast.success("Google disconnected");
    setVersion((v) => v + 1);
  };

  const sendSetPassword = async () => {
    setBusy(true);
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setBusy(false);
    if (error) toast.error(authErrorMessage(error));
    else toast.success(`We emailed a link to ${email} to set your password.`);
  };

  return (
    <Card>
      <h2 className="text-base font-semibold text-white">Sign-in methods</h2>

      <div className="mt-5 rounded-lg border border-zinc-800 bg-zinc-900/30 px-4 py-4">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5 text-sm font-medium text-zinc-200">
            <KeyRound size={16} className="text-zinc-500" /> Email and password
          </span>
          {hasPassword ? (
            <span className="text-xs text-emerald-400">Enabled</span>
          ) : (
            <Button variant="secondary" onClick={sendSetPassword} loading={busy} className="!py-1.5 text-xs">
              Set a password
            </Button>
          )}
        </div>
        {hasPassword && <ChangePassword />}
      </div>

      {(config?.googleEnabled || google) && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-900/30 px-4 py-4">
          <span className="text-sm font-medium text-zinc-200">Google</span>
          {accounts === null ? (
            <Spinner />
          ) : google ? (
            <Button
              variant="ghost"
              icon={Unlink}
              onClick={unlinkGoogle}
              loading={busy}
              disabled={!hasPassword}
              title={hasPassword ? undefined : "Set a password first so you can still sign in"}
              className="!py-1.5 text-xs"
            >
              Disconnect
            </Button>
          ) : (
            <Button variant="secondary" icon={Link2} onClick={linkGoogle} loading={busy} className="!py-1.5 text-xs">
              Connect Google
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
