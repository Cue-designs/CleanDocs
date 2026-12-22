import {
  AlertTriangle,
  Braces,
  Check,
  CloudOff,
  Code2,
  Copy,
  Loader2,
  Lock,
  Save,
  Search,
  Share2,
  TableProperties,
  TerminalSquare,
  Trash2,
  Zap,
} from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PLAN_LIMITS, byteLength, formatBytes } from "../../shared/plans";
import UserMenu from "../components/UserMenu";
import { ApiRequestError, api, errorMessage } from "../lib/api";
import { useSession } from "../lib/auth-client";
import { downloadText, fileSlug } from "../lib/download";
import { clearDraft, loadDraft, saveDraft } from "../lib/draft";
import { generateFromJson, toMarkdown } from "../lib/json-to-ts";
import { useMe } from "../lib/me";
import type { Doc, DocOptions } from "../lib/types";
import DocPicker from "./workspace/DocPicker";
import ExportMenu, { type ExportKind } from "./workspace/ExportMenu";
import FieldTable from "./workspace/FieldTable";
import OptionsBar from "./workspace/OptionsBar";
import ShareDialog from "./workspace/ShareDialog";

const sampleJson = JSON.stringify(
  {
    status: "success",
    code: 200,
    verified: true,
    data: {
      id: 42,
      name: "CleanDocs",
      createdAt: "2026-01-15T09:30:00Z",
      tags: ["api", "docs"],
      owner: { email: "ada@example.com", website: "https://example.com" },
    },
  },
  null,
  2,
);

const AUTOSAVE_DELAY_MS = 1500;

interface OpenDoc {
  id: string;
  shareId: string | null;
  readOnly: boolean;
}

interface Snapshot {
  title: string;
  json: string;
  descriptions: string;
  options: string;
}

function isValidJson(text: string): boolean {
  if (!text.trim()) return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function snapshotOf(value: {
  title: string;
  json: string;
  descriptions: Record<string, string>;
  options: DocOptions;
}): Snapshot {
  return {
    title: value.title.trim(),
    json: value.json,
    descriptions: JSON.stringify(value.descriptions),
    options: JSON.stringify(value.options),
  };
}

function sameSnapshot(a: Snapshot, b: Snapshot) {
  return (
    a.title === b.title &&
    a.json === b.json &&
    a.descriptions === b.descriptions &&
    a.options === b.options
  );
}

export default function Workspace() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: session, isPending: sessionPending } = useSession();
  const { me, refresh: refreshMe } = useMe();
  const docParam = params.get("doc");
  const userId = session?.user.id;

  // Unsaved work from this browser, unless a saved doc is being opened.
  const [initial] = useState(() => (docParam ? null : loadDraft()));
  const [jsonInput, setJsonInput] = useState(initial?.json ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [options, setOptions] = useState<DocOptions>(initial?.options ?? {});
  const [descriptions, setDescriptions] = useState<Record<string, string>>(
    initial?.descriptions ?? {},
  );
  const [generatedFrom, setGeneratedFrom] = useState(() =>
    initial && isValidJson(initial.json) ? initial.json : "",
  );
  const [errors, setErrors] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"table" | "interface">("table");
  const [searchQuery, setSearchQuery] = useState("");
  const [isCopied, setIsCopied] = useState(false);

  const [doc, setDoc] = useState<OpenDoc | null>(null);
  const [saved, setSaved] = useState<Snapshot | null>(null);
  const [loadError, setLoadError] = useState<{ id: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const saveChain = useRef<Promise<void>>(Promise.resolve());

  const deferredInput = useDeferredValue(jsonInput);
  const jsonValid = useMemo(() => isValidJson(deferredInput), [deferredInput]);
  const inputBytes = useMemo(() => byteLength(deferredInput), [deferredInput]);
  const limits = me?.limits ?? PLAN_LIMITS.free;
  const overSize = Boolean(session) && inputBytes > limits.maxDocBytes;

  const readOnly = doc?.readOnly ?? false;
  const loadingDoc =
    Boolean(docParam) && Boolean(userId) && doc?.id !== docParam && loadError?.id !== docParam;

  /* ---------------------------- generation ---------------------------- */

  const result = useMemo(() => {
    if (!generatedFrom) return null;
    try {
      return generateFromJson(generatedFrom, { ...options, descriptions });
    } catch {
      return null;
    }
  }, [generatedFrom, options, descriptions]);

  const fields = useMemo(() => result?.fields ?? [], [result]);
  const tsCode = result?.code ?? "";
  const filteredFields = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return fields;
    return fields.filter(
      (field) =>
        field.path.toLowerCase().includes(query) ||
        field.type.toLowerCase().includes(query) ||
        (descriptions[field.path] ?? field.autoDescription).toLowerCase().includes(query),
    );
  }, [fields, searchQuery, descriptions]);

  const handleGenerate = () => {
    setErrors(null);
    if (!jsonInput.trim()) {
      setErrors("Please paste some JSON data first");
      return;
    }
    try {
      JSON.parse(jsonInput);
      setGeneratedFrom(jsonInput);
    } catch (err: unknown) {
      setErrors(err instanceof Error ? err.message : "Invalid JSON format");
    }
  };

  /* ------------------------------ loading ----------------------------- */

  const applyDoc = useCallback((loaded: Doc) => {
    setJsonInput(loaded.json);
    setTitle(loaded.title);
    setOptions(loaded.options ?? {});
    setDescriptions(loaded.descriptions ?? {});
    setGeneratedFrom(isValidJson(loaded.json) ? loaded.json : "");
    setDoc({ id: loaded.id, shareId: loaded.shareId, readOnly: loaded.readOnly });
    setSaved(snapshotOf(loaded));
    setErrors(null);
    setSaveError(null);
    setLoadError(null);
  }, []);

  useEffect(() => {
    if (!docParam || !userId || doc?.id === docParam) return;
    const controller = new AbortController();
    api<{ doc: Doc }>(`/docs/${encodeURIComponent(docParam)}`, { signal: controller.signal })
      .then(({ doc: loaded }) => applyDoc(loaded))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError({ id: docParam, message: errorMessage(error) });
        }
      });
    return () => controller.abort();
  }, [docParam, userId, doc?.id, applyDoc]);

  /* ------------------------------- saving ------------------------------ */

  const current = useMemo(
    () => snapshotOf({ title, json: jsonInput, descriptions, options }),
    [title, jsonInput, descriptions, options],
  );
  const dirty = doc !== null && saved !== null && !sameSnapshot(current, saved);

  const showLimitError = useCallback(
    (error: unknown) => {
      if (
        error instanceof ApiRequestError &&
        (error.code === "DOC_LIMIT_REACHED" || error.code === "DOC_TOO_LARGE")
      ) {
        toast(
          (t) => (
            <span className="text-sm">
              {error.message}{" "}
              <button
                type="button"
                className="font-semibold text-emerald-400 underline"
                onClick={() => {
                  toast.dismiss(t.id);
                  navigate("/pricing");
                }}
              >
                See Pro
              </button>
            </span>
          ),
          { id: "doc-limit", duration: 8000 },
        );
        return true;
      }
      return false;
    },
    [navigate],
  );

  /** Saves pending edits to the open doc; saves run one at a time. */
  const persist = useCallback(() => {
    if (!doc || doc.readOnly || !isValidJson(jsonInput) || !title.trim()) return;
    const snapshot = current;
    const body = { title: title.trim(), json: jsonInput, descriptions, options };
    const id = doc.id;
    setSaving(true);
    saveChain.current = saveChain.current.then(async () => {
      try {
        await api(`/docs/${id}`, { method: "PATCH", json: body });
        setSaved(snapshot);
        setSaveError(null);
      } catch (error) {
        if (error instanceof ApiRequestError && error.code === "DOC_READ_ONLY") {
          setDoc((open) => (open && open.id === id ? { ...open, readOnly: true } : open));
        }
        if (!showLimitError(error)) setSaveError(errorMessage(error));
      } finally {
        setSaving(false);
      }
    });
  }, [doc, jsonInput, title, current, descriptions, options, showLimitError]);

  useEffect(() => {
    if (!dirty || readOnly || !jsonValid) return;
    const timer = setTimeout(persist, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [dirty, readOnly, jsonValid, persist]);

  /** First save: creates the doc (or asks a signed-out user to sign in). */
  const createDoc = async () => {
    if (!session) {
      saveDraft({ json: jsonInput, title, options, descriptions, docId: null });
      toast("Sign in to save. Your work is kept in this browser.", { id: "sign-in-to-save" });
      navigate(`/signin?redirect=${encodeURIComponent("/workspace")}`);
      return;
    }
    if (!isValidJson(jsonInput)) {
      toast.error("Fix the JSON before saving.");
      return;
    }
    const docTitle = title.trim() || "Untitled doc";
    setSaving(true);
    try {
      const { doc: created } = await api<{ doc: Doc }>("/docs", {
        method: "POST",
        json: { title: docTitle, json: jsonInput, descriptions, options },
      });
      setTitle(docTitle);
      setDoc({ id: created.id, shareId: created.shareId, readOnly: false });
      setSaved(snapshotOf({ title: docTitle, json: jsonInput, descriptions, options }));
      setSaveError(null);
      if (!generatedFrom) setGeneratedFrom(jsonInput);
      clearDraft();
      setParams({ doc: created.id }, { replace: true });
      refreshMe();
      toast.success("Saved to My docs");
    } catch (error) {
      if (!showLimitError(error)) toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const saveNow = () => {
    if (doc) persist();
    else void createDoc();
  };

  // Keep unsaved work in this browser (signed out, or not saved yet).
  useEffect(() => {
    if (doc || docParam) return;
    const timer = setTimeout(
      () => saveDraft({ json: jsonInput, title, options, descriptions, docId: null }),
      400,
    );
    return () => clearTimeout(timer);
  }, [doc, docParam, jsonInput, title, options, descriptions]);

  // Warn before closing the tab with edits that aren't saved yet.
  useEffect(() => {
    if (!dirty && !saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, saving]);

  const startNewDoc = () => {
    if (dirty) persist();
    setDoc(null);
    setSaved(null);
    setJsonInput("");
    setTitle("");
    setOptions({});
    setDescriptions({});
    setGeneratedFrom("");
    setErrors(null);
    setSaveError(null);
    setLoadError(null);
    clearDraft();
    setParams({});
  };

  const openDoc = (id: string) => {
    if (id === doc?.id) return;
    if (dirty) persist();
    setParams({ doc: id });
  };

  /* ---------------------------- keyboard ----------------------------- */

  const saveNowRef = useRef(saveNow);
  useEffect(() => {
    saveNowRef.current = saveNow;
  });

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      } else if (key === "s") {
        event.preventDefault();
        saveNowRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  /* ----------------------------- actions ----------------------------- */

  const hasOutput = Boolean(result);

  const handleCopy = async () => {
    if (!hasOutput) return;
    try {
      const text =
        activeTab === "interface"
          ? tsCode
          : JSON.stringify(
              fields.map((field) => ({
                path: field.path,
                type: field.type,
                optional: field.optional,
                description: descriptions[field.path] ?? field.autoDescription,
              })),
              null,
              2,
            );
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy to the clipboard.");
    }
  };

  const handleShare = async () => {
    if (doc) {
      setShareOpen(true);
      return;
    }
    if (session) {
      toast("Save this doc first, then create a share link.", { id: "save-to-share" });
      return;
    }
    if (navigator.share && hasOutput) {
      try {
        await navigator.share({ title: "CleanDocs output", text: tsCode });
      } catch {
        // The user closed the share sheet.
      }
      return;
    }
    toast("Sign in and save the doc to get a share link.", { id: "sign-in-to-share" });
  };

  const handleExport = async (kind: ExportKind) => {
    if (!result) return;
    const name = fileSlug(title || "api-response");
    const markdown = () => toMarkdown(title || "API response", result.fields, descriptions, result.code);
    if (kind === "copy-markdown") {
      await navigator.clipboard.writeText(markdown());
      toast.success("Markdown copied");
    } else if (kind === "download-md") {
      downloadText(`${name}.md`, markdown(), "text/markdown");
    } else if (kind === "download-ts") {
      downloadText(`${name}.ts`, `${result.code}\n`, "text/plain");
    } else {
      downloadText(`${name}.json`, JSON.stringify(JSON.parse(generatedFrom), null, 2), "application/json");
    }
  };

  const changeDescription = (path: string, value: string) => {
    setDescriptions((previous) => {
      const next = { ...previous };
      if (value) next[path] = value;
      else delete next[path];
      return next;
    });
  };

  let inputStatus = "Waiting for JSON";
  if (deferredInput.trim()) inputStatus = jsonValid ? "Valid JSON" : "Incomplete JSON";

  const currentDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  /* ------------------------------ render ----------------------------- */

  const saveStatus = (() => {
    if (!doc) return null;
    if (readOnly)
      return (
        <span className="flex items-center gap-1.5 text-xs text-amber-400">
          <Lock size={13} /> Read-only
        </span>
      );
    if (saving)
      return (
        <span className="flex items-center gap-1.5 text-xs text-zinc-400">
          <Loader2 size={13} className="animate-spin" /> Saving…
        </span>
      );
    if (saveError)
      return (
        <button type="button" onClick={persist} className="flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300" title={saveError}>
          <CloudOff size={13} /> Not saved — retry
        </button>
      );
    if (dirty)
      return (
        <span className="text-xs text-zinc-500">{jsonValid ? "Unsaved changes" : "Fix the JSON to save"}</span>
      );
    return (
      <span className="flex items-center gap-1.5 text-xs text-emerald-400">
        <Check size={13} /> Saved
      </span>
    );
  })();

  return (
    <>
      <div className="workspace-shell flex h-screen min-h-[600px] w-full flex-col overflow-hidden bg-zinc-950 font-sans text-zinc-100">
        {/* HEADER */}
        <header className="flex w-full shrink-0 flex-wrap items-center justify-between gap-4 border-b border-zinc-800 bg-zinc-900/30 px-5 py-3 md:px-8 md:py-4">
          <Link to="/" className="flex items-center gap-3 transition-opacity hover:opacity-80">
            <div className="rounded-md border border-emerald-500/30 bg-emerald-500/20 p-1.5 text-emerald-400">
              <TerminalSquare size={18} />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">CleanDocs</span>
            <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400">
              Beta
            </span>
          </Link>

          <div className="flex w-full items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2 text-sm transition-all focus-within:border-emerald-500/50 focus-within:ring-1 focus-within:ring-emerald-500/20 sm:w-[min(400px,45vw)]">
            <div className="flex w-full items-center gap-2 text-zinc-400">
              <Search size={16} />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search fields, types, descriptions..."
                aria-label="Search fields"
                className="w-full border-none bg-transparent text-zinc-300 placeholder-zinc-500 outline-none"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <kbd className="ml-2 whitespace-nowrap rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-zinc-500">
              Ctrl + K
            </kbd>
          </div>

          <div className="flex items-center gap-3">
            {session && <DocPicker currentId={doc?.id ?? null} onOpen={openDoc} onNew={startNewDoc} />}
            <Link to="/pricing" className="text-sm text-zinc-400 transition-colors hover:text-emerald-300">
              Pricing
            </Link>
            <UserMenu />
          </div>
        </header>

        {/* MAIN CONTENT */}
        <main className="workspace-main flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row md:overflow-hidden">
          {/* Left Panel */}
          <section className="panel-enter flex min-h-[560px] w-full flex-col border-b border-zinc-800 bg-zinc-950 p-5 md:h-full md:min-h-0 md:w-1/2 md:border-b-0 md:border-r md:p-6">
            <div className="mb-3 flex items-center gap-3">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Untitled doc"
                aria-label="Doc title"
                maxLength={120}
                readOnly={readOnly}
                className="min-w-0 flex-1 truncate border-b border-transparent bg-transparent pb-1 text-lg font-semibold text-white placeholder-zinc-600 outline-none transition-colors focus:border-zinc-700"
              />
              {saveStatus}
              {!doc && (
                <button
                  type="button"
                  onClick={() => void createDoc()}
                  disabled={saving || sessionPending}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-200 transition-all hover:border-emerald-500 hover:bg-zinc-700 disabled:opacity-60"
                  title="Save (Ctrl + S)"
                >
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  {session || sessionPending ? "Save" : "Sign in to save"}
                </button>
              )}
            </div>

            {loadingDoc && (
              <p className="mb-3 flex items-center gap-2 text-xs text-zinc-500">
                <Loader2 size={13} className="animate-spin" /> Opening doc…
              </p>
            )}
            {docParam && !sessionPending && !session && (
              <p className="mb-3 rounded-lg border border-sky-500/20 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                <Link to={`/signin?redirect=${encodeURIComponent(`/workspace?doc=${docParam}`)}`} className="font-semibold underline">
                  Sign in
                </Link>{" "}
                to open this saved doc.
              </p>
            )}
            {loadError && loadError.id === docParam && (
              <p className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                <AlertTriangle size={13} /> {loadError.message}
                <button type="button" onClick={startNewDoc} className="font-semibold underline">
                  Start a new doc
                </button>
              </p>
            )}
            {readOnly && (
              <p className="mb-3 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-200">
                This doc is read-only on the free plan, which keeps your 10 oldest docs editable.{" "}
                <Link to="/pricing" className="font-semibold underline">
                  Upgrade to Pro
                </Link>{" "}
                or delete other docs to edit it.
              </p>
            )}

            <div className="mb-2 flex items-center justify-between gap-3">
              <span
                className={`text-xs font-medium ${inputStatus === "Valid JSON" ? "text-emerald-400" : inputStatus === "Incomplete JSON" ? "text-amber-400" : "text-zinc-500"}`}
              >
                <span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-current" />
                {inputStatus}
                {deferredInput && (
                  <span className={`ml-2 font-mono ${overSize ? "text-amber-400" : "text-zinc-600"}`}>
                    {formatBytes(inputBytes)}
                    {session ? ` / ${formatBytes(limits.maxDocBytes)}` : ""}
                  </span>
                )}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setJsonInput(sampleJson);
                    setErrors(null);
                  }}
                  disabled={readOnly}
                  className="flex items-center gap-1.5 rounded px-2 py-1 text-xs text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-emerald-300 disabled:opacity-40"
                  title="Load a sample JSON response"
                >
                  <Braces size={14} />
                  Sample
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setJsonInput("");
                    setErrors(null);
                  }}
                  disabled={!jsonInput || readOnly}
                  className="flex items-center gap-1.5 rounded px-2 py-1 text-xs text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Clear input"
                >
                  <Trash2 size={13} />
                  Clear
                </button>
              </div>
            </div>

            <textarea
              className={`editor-input min-h-0 flex-1 resize-none overflow-y-auto rounded-xl border bg-zinc-900/20 p-4 font-mono text-sm text-zinc-300 placeholder-zinc-700 focus:border-zinc-700 focus:outline-none ${errors ? "border-red-500/50" : "border-zinc-900"}`}
              placeholder={`{\n  "status": "success", \n  "code": 200,\n  "verified": true,\n  "data": {}\n}`}
              value={jsonInput}
              readOnly={readOnly}
              spellCheck={false}
              aria-label="JSON input"
              onChange={(e) => setJsonInput(e.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                  event.preventDefault();
                  handleGenerate();
                }
              }}
            />
            {errors && (
              <p className="mt-2 rounded-lg border border-red-500/10 bg-red-500/5 px-3 py-2 font-mono text-xs text-red-400" role="alert">
                {errors}
              </p>
            )}

            <div className="mt-4 flex w-full flex-col rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-3 transition-colors hover:border-zinc-700">
              <button
                type="button"
                onClick={handleGenerate}
                className="generate-button flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-3 font-bold tracking-wide text-zinc-950 shadow-[0_0_15px_rgba(16,185,129,0.2)] transition-all hover:bg-emerald-400 active:scale-[0.99]"
              >
                <Zap size={18} fill="currentColor" />
                Generate Typed Docs
              </button>
              <p className="mt-2 flex justify-center py-1 text-xs text-zinc-500">
                Parses JSON into typed fields and nested TypeScript types
              </p>
              <p className="flex justify-center pt-1 font-mono text-[11px] text-zinc-600">
                Ctrl + Enter to generate · Ctrl + S to save
              </p>
            </div>
          </section>

          {/* Right Panel */}
          <section className="panel-enter relative flex min-h-[520px] w-full flex-col bg-zinc-950 p-5 md:h-full md:min-h-0 md:w-1/2 md:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 pb-3">
              <div className="flex gap-2" role="tablist" aria-label="Output">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "table"}
                  onClick={() => setActiveTab("table")}
                  className={`flex items-center justify-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                    activeTab === "table"
                      ? "border border-emerald-700/50 bg-zinc-800/50 text-emerald-400"
                      : "border border-transparent text-zinc-500 hover:bg-zinc-800/30 hover:text-zinc-300"
                  }`}
                >
                  <TableProperties size={16} />
                  Interactive Table
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "interface"}
                  onClick={() => setActiveTab("interface")}
                  className={`flex items-center justify-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
                    activeTab === "interface"
                      ? "border border-emerald-700/50 bg-zinc-800/50 text-emerald-400"
                      : "border border-transparent text-zinc-500 hover:bg-zinc-800/30 hover:text-zinc-300"
                  }`}
                >
                  <Code2 size={16} />
                  TypeScript
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="mr-1 flex items-center gap-1.5 whitespace-nowrap text-xs text-zinc-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
                  {fields.length} fields
                </span>
                <button
                  type="button"
                  onClick={handleShare}
                  disabled={!hasOutput && !doc}
                  className="rounded p-1.5 text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  title={doc ? "Share link" : "Share"}
                  aria-label="Share"
                >
                  <Share2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  disabled={!hasOutput}
                  className="flex items-center gap-1.5 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-400 transition-all hover:border-zinc-700 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isCopied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  {isCopied ? "Copied!" : "Copy"}
                </button>
                <ExportMenu
                  allowed={me?.limits.exports ?? false}
                  signedIn={Boolean(session)}
                  disabled={!hasOutput}
                  onExport={(kind) => void handleExport(kind)}
                />
              </div>
            </div>

            <OptionsBar options={options} onChange={setOptions} disabled={readOnly} />

            <section className="flex flex-1 flex-col overflow-hidden rounded-xl border border-dashed border-zinc-800 bg-zinc-950">
              {activeTab === "table" ? (
                <FieldTable
                  fields={filteredFields}
                  descriptions={descriptions}
                  onDescriptionChange={changeDescription}
                  readOnly={readOnly}
                  hasOutput={hasOutput}
                />
              ) : (
                <div className="relative flex h-full w-full flex-col overflow-auto bg-zinc-900/10 p-6 font-mono text-sm text-zinc-300">
                  {tsCode === "" ? (
                    <div className="flex flex-1 items-center justify-center font-sans text-zinc-600">
                      Awaiting JSON data...
                    </div>
                  ) : (
                    <pre className="code-reveal whitespace-pre-wrap leading-relaxed text-zinc-400">{tsCode}</pre>
                  )}
                </div>
              )}
            </section>
          </section>
        </main>

        {/* FOOTER */}
        <footer className="workspace-footer">
          <div className="footer-marquee workspace-footer-marquee" aria-label="JSON in, types out, docs ready">
            <div className="footer-marquee-track" aria-hidden="true">
              {Array.from({ length: 2 }, (_, index) => (
                <span className="footer-marquee-group" key={index}>
                  <span>JSON IN</span>
                  <i />
                  <span>TYPES OUT</span>
                  <i />
                  <span>DOCS READY</span>
                  <i />
                  <span>SHIP WITH CLARITY</span>
                  <i />
                </span>
              ))}
            </div>
          </div>
          <div className="workspace-footer-bottom">
            <span className="workspace-footer-status">
              <i /> SYSTEMS OPERATIONAL
            </span>
            <Link to="/" className="workspace-footer-brand">
              <TerminalSquare size={14} /> CleanDocs
            </Link>
            <nav className="workspace-footer-links" aria-label="Workspace footer navigation">
              <Link to="/pricing">Pricing</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
            </nav>
            <span className="workspace-footer-credit">
              Built by Cajetan <i /> {currentDate}
            </span>
          </div>
        </footer>
      </div>

      {shareOpen && doc && (
        <ShareDialog
          docId={doc.id}
          shareId={doc.shareId}
          onChange={(shareId) => setDoc((open) => (open ? { ...open, shareId } : open))}
          onClose={() => setShareOpen(false)}
        />
      )}
    </>
  );
}
