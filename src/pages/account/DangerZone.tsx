import { Trash2 } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { Alert, Button, Card } from "../../components/ui";
import { authClient, authErrorMessage } from "../../lib/auth-client";

export default function DangerZone({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const requestDeletion = async () => {
    setBusy(true);
    const { error } = await authClient.deleteUser({ callbackURL: "/signin?deleted=1" });
    setBusy(false);
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    setSent(true);
    setConfirming(false);
  };

  return (
    <Card className="border-red-500/20">
      <h2 className="text-base font-semibold text-red-300">Delete account</h2>
      <p className="mt-1 text-sm text-zinc-400">
        Permanently deletes your account, saved docs and share links, and cancels any Pro
        subscription. This can't be undone.
      </p>
      <div className="mt-5">
        {sent ? (
          <Alert tone="info">
            We sent a confirmation link to <strong>{email}</strong>. Open it in this browser within
            24 hours to finish deleting your account.
          </Alert>
        ) : confirming ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-zinc-300">Email me a link to confirm?</span>
            <Button variant="danger" icon={Trash2} onClick={requestDeletion} loading={busy}>
              Send confirmation email
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="danger" icon={Trash2} onClick={() => setConfirming(true)}>
            Delete my account
          </Button>
        )}
      </div>
    </Card>
  );
}
