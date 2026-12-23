import { ChevronDown, FilePlus2, FileText, Lock, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Spinner } from "../../components/ui";
import { api, errorMessage } from "../../lib/api";
import type { DocSummary } from "../../lib/types";

interface DocPickerProps {
  currentId: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
}

function relativeTime(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

/** Quick-open dropdown for saved docs in the workspace header. */
export default function DocPicker({ currentId, onOpen, onNew }: DocPickerProps) {
  const [open, setOpen] = useState(false);
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    api<{ docs: DocSummary[] }>("/docs?sort=updated", { signal: controller.signal })
      .then((result) => {
        setDocs(result.docs);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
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
      controller.abort();
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const filtered = (docs ?? []).filter((doc) =>
    doc.title.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-300 transition-colors hover:border-zinc-700 hover:text-white"
      >
        <FileText size={15} /> My docs <ChevronDown size={14} className="text-zinc-500" />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-zinc-800 bg-zinc-950 p-1.5 shadow-2xl shadow-black/50" role="menu">
          <div className="flex items-center gap-2 border-b border-zinc-800 px-2.5 pb-2 pt-1 text-zinc-500">
            <Search size={14} />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Find a doc…"
              aria-label="Find a doc"
              className="w-full bg-transparent text-sm text-zinc-200 placeholder-zinc-600 outline-none"
            />
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNew();
            }}
            className="mt-1 flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-emerald-300 hover:bg-zinc-800"
          >
            <FilePlus2 size={15} /> New doc
          </button>
          <div className="max-h-72 overflow-y-auto py-1">
            {error ? (
              <p className="px-3 py-3 text-xs text-red-400">{error}</p>
            ) : docs === null ? (
              <div className="flex justify-center py-4 text-zinc-500">
                <Spinner />
              </div>
            ) : filtered.length === 0 ? (
              <p className="px-3 py-3 text-xs text-zinc-500">
                {docs.length === 0 ? "No saved docs yet." : "No docs match."}
              </p>
            ) : (
              filtered.slice(0, 20).map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onOpen(doc.id);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-zinc-800 ${
                    doc.id === currentId ? "bg-zinc-900 text-white" : "text-zinc-300"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {doc.readOnly && <Lock size={12} className="shrink-0 text-amber-400" aria-label="Read-only" />}
                    <span className="truncate">{doc.title}</span>
                  </span>
                  <span className="shrink-0 text-xs text-zinc-600">{relativeTime(doc.updatedAt)}</span>
                </button>
              ))
            )}
          </div>
          <Link
            to="/docs"
            className="block border-t border-zinc-800 px-3 pb-1.5 pt-2.5 text-xs font-semibold text-zinc-400 hover:text-emerald-300"
          >
            View all docs →
          </Link>
        </div>
      )}
    </div>
  );
}
