import { Check, Copy, Globe, Lock, X } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { Button } from "../../components/ui";
import { api, errorMessage } from "../../lib/api";
import { shareUrl } from "../../lib/share";

interface ShareDialogProps {
  docId: string;
  shareId: string | null;
  onChange: (shareId: string | null) => void;
  onClose: () => void;
}

/** Turns a doc's public read-only link on or off and copies it. */
export default function ShareDialog({ docId, shareId, onChange, onClose }: ShareDialogProps) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const enable = async () => {
    setBusy(true);
    try {
      const result = await api<{ shareId: string }>(`/docs/${docId}/share`, { method: "POST" });
      onChange(result.shareId);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    try {
      await api(`/docs/${docId}/share`, { method: "DELETE" });
      onChange(null);
      toast.success("Share link turned off");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!shareId) return;
    await navigator.clipboard.writeText(shareUrl(shareId));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-zinc-100 shadow-2xl"
      >
        <header className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="share-title" className="text-lg font-bold text-white">
              Share this doc
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Anyone with the link can view the JSON, types and descriptions. They can't edit.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-zinc-500 hover:text-zinc-200" aria-label="Close">
            <X size={18} />
          </button>
        </header>

        {shareId ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5">
              <Globe size={15} className="shrink-0 text-emerald-400" />
              <input
                readOnly
                value={shareUrl(shareId)}
                onFocus={(event) => event.target.select()}
                aria-label="Share link"
                className="w-full bg-transparent font-mono text-xs text-zinc-200 outline-none"
              />
              <button type="button" onClick={copy} className="shrink-0 text-zinc-400 hover:text-white" aria-label="Copy link">
                {copied ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
              </button>
            </div>
            <div className="flex justify-between gap-3">
              <Button variant="danger" onClick={disable} loading={busy} icon={Lock}>
                Turn off link
              </Button>
              <Button onClick={copy} icon={copied ? Check : Copy}>
                {copied ? "Copied" : "Copy link"}
              </Button>
            </div>
            <p className="text-xs text-zinc-500">
              Turning the link off breaks it for good. Turning sharing back on creates a new link.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-900/40 px-3 py-3 text-sm text-zinc-400">
              <Lock size={15} className="text-zinc-500" /> Only you can see this doc.
            </div>
            <Button onClick={enable} loading={busy} icon={Globe} className="w-full">
              Create share link
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
