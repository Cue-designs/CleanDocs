import { ArrowUpRight, Check, Code2, Copy, TableProperties, TerminalSquare } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FullPageSpinner } from "../components/ui";
import { ApiRequestError, api, errorMessage } from "../lib/api";
import { generateFromJson } from "../lib/json-to-ts";
import type { SharedDoc as SharedDocData } from "../lib/types";
import NotFound from "./NotFound";
import FieldTable from "./workspace/FieldTable";

/** Public, read-only view of a shared doc at /d/:shareId. */
export default function SharedDoc() {
  const { shareId = "" } = useParams();
  const [doc, setDoc] = useState<SharedDocData | null>(null);
  const [error, setError] = useState<{ notFound: boolean; message: string } | null>(null);
  const [tab, setTab] = useState<"table" | "interface">("table");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.append(robots);
    return () => robots.remove();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api<{ doc: SharedDocData }>(`/share/${encodeURIComponent(shareId)}`, { signal: controller.signal })
      .then((result) => {
        setDoc(result.doc);
        document.title = `${result.doc.title} · CleanDocs`;
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError({
          notFound: err instanceof ApiRequestError && err.status === 404,
          message: errorMessage(err),
        });
      });
    return () => controller.abort();
  }, [shareId]);

  const output = useMemo(() => {
    if (!doc) return null;
    try {
      return generateFromJson(doc.json, { ...doc.options, descriptions: doc.descriptions });
    } catch {
      return null;
    }
  }, [doc]);

  if (error?.notFound) return <NotFound />;
  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-6 text-sm text-red-300">
        {error.message}
      </div>
    );
  }
  if (!doc) return <FullPageSpinner />;

  const copy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 font-sans text-zinc-100">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 bg-zinc-900/30 px-5 py-3 md:px-8 md:py-4">
        <Link to="/" className="flex items-center gap-3 transition-opacity hover:opacity-80">
          <span className="rounded-md border border-emerald-500/30 bg-emerald-500/20 p-1.5 text-emerald-400">
            <TerminalSquare size={18} />
          </span>
          <span className="text-xl font-bold tracking-tight text-white">CleanDocs</span>
        </Link>
        <Link
          to="/workspace"
          className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-200 transition-all hover:border-emerald-500"
        >
          Document your own API <ArrowUpRight size={15} />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-8 md:px-8">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Shared API reference</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">{doc.title}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Updated {new Date(doc.updatedAt).toLocaleDateString(undefined, { dateStyle: "medium" })} · Read-only
          </p>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 pb-3">
          <div className="flex gap-2" role="tablist">
            {(
              [
                ["table", "Fields", TableProperties],
                ["interface", "TypeScript", Code2],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                  tab === id
                    ? "border border-emerald-700/50 bg-zinc-800/50 text-emerald-400"
                    : "border border-transparent text-zinc-500 hover:text-zinc-300"
                }`}
              >
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={copy}
            disabled={!output}
            className="flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 hover:border-zinc-700"
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            {copied ? "Copied!" : "Copy TypeScript"}
          </button>
        </div>

        <section className="min-h-[420px] flex-1 overflow-hidden rounded-xl border border-dashed border-zinc-800">
          {!output ? (
            <p className="p-6 text-sm text-zinc-500">This doc's JSON couldn't be parsed.</p>
          ) : tab === "table" ? (
            <FieldTable
              fields={output.fields}
              descriptions={doc.descriptions}
              onDescriptionChange={() => {}}
              readOnly
              hasOutput
            />
          ) : (
            <pre className="h-full overflow-auto whitespace-pre-wrap p-6 font-mono text-sm leading-relaxed text-zinc-400">
              {output.code}
            </pre>
          )}
        </section>
      </main>
    </div>
  );
}
