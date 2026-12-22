import { ChevronDown, Download, FileCode2, FileJson2, FileText, Lock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";

export type ExportKind = "copy-markdown" | "download-ts" | "download-md" | "download-json";

interface ExportMenuProps {
  allowed: boolean;
  signedIn: boolean;
  disabled: boolean;
  onExport: (kind: ExportKind) => void;
}

const ITEMS: { kind: ExportKind; label: string; icon: typeof FileText }[] = [
  { kind: "copy-markdown", label: "Copy as Markdown table", icon: FileText },
  { kind: "download-md", label: "Download .md", icon: Download },
  { kind: "download-ts", label: "Download .ts", icon: FileCode2 },
  { kind: "download-json", label: "Download .json", icon: FileJson2 },
];

/** Markdown and file exports (a Pro feature). */
export default function ExportMenu({ allowed, signedIn, disabled, onExport }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setOpen(false);
      } else if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const choose = (kind: ExportKind) => {
    setOpen(false);
    if (!allowed) {
      toast(
        (t) => (
          <span className="text-sm">
            Markdown and file exports are part of Pro.{" "}
            <button
              type="button"
              className="font-semibold text-emerald-400 underline"
              onClick={() => {
                toast.dismiss(t.id);
                navigate(signedIn ? "/pricing" : "/signup?redirect=%2Fpricing");
              }}
            >
              See plans
            </button>
          </span>
        ),
        { id: "exports-pro" },
      );
      return;
    }
    onExport(kind);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-400 transition-all hover:border-zinc-700 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Export <ChevronDown size={13} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-50 mt-2 w-56 rounded-xl border border-zinc-800 bg-zinc-950 p-1.5 shadow-2xl shadow-black/50">
          {ITEMS.map(({ kind, label, icon: Icon }) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              onClick={() => choose(kind)}
              className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm text-zinc-300 hover:bg-zinc-800 hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                <Icon size={15} /> {label}
              </span>
              {!allowed && <Lock size={12} className="text-amber-400" aria-label="Pro" />}
            </button>
          ))}
          {!allowed && (
            <p className="border-t border-zinc-800 px-3 pb-1 pt-2 text-[11px] text-zinc-500">Exports are included in Pro.</p>
          )}
        </div>
      )}
    </div>
  );
}
