import { FilePlus2, FileText, Globe, Lock, Search, Share2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import { formatBytes } from "../../shared/plans";
import AppHeader from "../components/AppHeader";
import { Button, Spinner } from "../components/ui";
import { api, errorMessage } from "../lib/api";
import { clearDraft } from "../lib/draft";
import { useMe } from "../lib/me";
import type { DocSummary } from "../lib/types";
import ShareDialog from "./workspace/ShareDialog";

type Sort = "updated" | "created" | "name";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function Docs() {
  const navigate = useNavigate();
  const { me, refresh: refreshMe } = useMe();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState<Sort>("updated");
  const [docs, setDocs] = useState<DocSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [sharing, setSharing] = useState<DocSummary | null>(null);
  const [deleting, setDeleting] = useState<DocSummary | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "My docs · CleanDocs";
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    const search = new URLSearchParams({ sort });
    if (debounced) search.set("q", debounced);
    api<{ docs: DocSummary[] }>(`/docs?${search}`, { signal: controller.signal })
      .then((result) => {
        setDocs(result.docs);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [debounced, sort, version]);

  const newDoc = () => {
    clearDraft();
    navigate("/workspace");
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/docs/${deleting.id}`, { method: "DELETE" });
      toast.success(`Deleted "${deleting.title}"`);
      setDeleting(null);
      setVersion((v) => v + 1);
      refreshMe();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const limit = me?.limits.maxDocs ?? null;
  const used = me?.usage.docs ?? 0;

  return (
    <div className="min-h-screen bg-zinc-950 font-sans text-zinc-100">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-5 py-10 md:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">My docs</h1>
            {me && (
              <p className="mt-1 text-sm text-zinc-400">
                {limit === null ? (
                  <>
                    {used} saved docs · <span className="text-emerald-300">Pro</span>
                  </>
                ) : (
                  <>
                    {used} of {limit} docs on the free plan ·{" "}
                    <Link to="/pricing" className="font-semibold text-emerald-400 hover:text-emerald-300">
                      Upgrade for unlimited
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>
          <Button icon={FilePlus2} onClick={newDoc}>
            New doc
          </Button>
        </div>

        {limit !== null && used > limit && (
          <p className="mb-6 rounded-lg border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            You have more docs than the free plan allows. Your {limit} oldest docs stay editable; newer
            ones are read-only until you upgrade or delete some. Nothing has been deleted.
          </p>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-zinc-500 focus-within:border-emerald-500/50">
            <Search size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by title"
              aria-label="Search docs"
              className="w-full bg-transparent text-sm text-zinc-200 placeholder-zinc-600 outline-none"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-zinc-400">
            Sort
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as Sort)}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 outline-none focus:border-emerald-500/50"
            >
              <option value="updated">Last edited</option>
              <option value="created">Newest</option>
              <option value="name">Name</option>
            </select>
          </label>
        </div>

        {error ? (
          <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
        ) : docs === null ? (
          <div className="flex justify-center py-16 text-zinc-500">
            <Spinner size={20} />
          </div>
        ) : docs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 px-6 py-16 text-center">
            <FileText size={28} className="mx-auto text-zinc-600" />
            <p className="mt-4 font-semibold text-zinc-200">{debounced ? "No docs match your search" : "No saved docs yet"}</p>
            {!debounced && (
              <p className="mt-1 text-sm text-zinc-500">
                Generate types in the workspace and press Save to keep them here.
              </p>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-zinc-900 overflow-hidden rounded-2xl border border-zinc-800">
            {docs.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center gap-4 bg-zinc-900/20 px-5 py-4 transition-colors hover:bg-zinc-900/50">
                <Link to={`/workspace?doc=${doc.id}`} className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold text-zinc-100">{doc.title}</span>
                    {doc.shareId && (
                      <span className="flex shrink-0 items-center gap-1 rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] text-emerald-300">
                        <Globe size={11} /> Shared
                      </span>
                    )}
                    {doc.readOnly && (
                      <span className="flex shrink-0 items-center gap-1 rounded border border-amber-500/20 bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-300">
                        <Lock size={11} /> Read-only
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-xs text-zinc-500">
                    {formatBytes(doc.sizeBytes)} · Edited {formatDate(doc.updatedAt)} · Created {formatDate(doc.createdAt)}
                  </span>
                </Link>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSharing(doc)}
                    className="rounded-md p-2 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-emerald-300"
                    aria-label={`Share ${doc.title}`}
                    title="Share"
                  >
                    <Share2 size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(doc)}
                    className="rounded-md p-2 text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-400"
                    aria-label={`Delete ${doc.title}`}
                    title="Delete"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>

      {sharing && (
        <ShareDialog
          docId={sharing.id}
          shareId={sharing.shareId}
          onChange={(shareId) => {
            setSharing((current) => (current ? { ...current, shareId } : current));
            setDocs((list) => list?.map((d) => (d.id === sharing.id ? { ...d, shareId } : d)) ?? list);
          }}
          onClose={() => setSharing(null)}
        />
      )}

      {deleting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setDeleting(null);
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-950 p-6"
          >
            <h2 id="delete-title" className="text-lg font-bold text-white">
              Delete this doc?
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              <strong className="text-zinc-200">{deleting.title}</strong> and its share link will be
              deleted for good.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setDeleting(null)} disabled={busy}>
                Cancel
              </Button>
              <Button variant="danger" onClick={confirmDelete} loading={busy} icon={Trash2}>
                Delete
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
