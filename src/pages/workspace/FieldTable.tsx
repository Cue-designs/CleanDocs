import { Pencil, RotateCcw } from "lucide-react";
import { useState, type CSSProperties, type KeyboardEvent } from "react";
import type { FieldKind, FieldRow } from "../../lib/json-to-ts";

const KIND_STYLES: Record<FieldKind, string> = {
  string: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  number: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  boolean: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
  object: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  array: "bg-teal-500/10 text-teal-400 border-teal-500/20",
  union: "bg-fuchsia-500/10 text-fuchsia-300 border-fuchsia-500/20",
  null: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
  unknown: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20",
};

interface FieldTableProps {
  fields: FieldRow[];
  descriptions: Record<string, string>;
  onDescriptionChange: (path: string, value: string) => void;
  readOnly: boolean;
  hasOutput: boolean;
}

function DescriptionCell({
  field,
  custom,
  onSave,
  readOnly,
}: {
  field: FieldRow;
  custom: string | undefined;
  onSave: (value: string) => void;
  readOnly: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const shown = custom ?? field.autoDescription;

  const start = () => {
    if (readOnly) return;
    setDraft(shown);
    setEditing(true);
  };
  const commit = () => {
    setEditing(false);
    const value = draft.trim();
    onSave(value === field.autoDescription ? "" : value);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit();
    } else if (event.key === "Escape") {
      setEditing(false);
    }
  };

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        maxLength={1000}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        aria-label={`Description for ${field.path}`}
        className="w-full rounded border border-emerald-500/40 bg-zinc-900 px-2 py-1 text-xs text-zinc-100 outline-none ring-1 ring-emerald-500/20"
      />
    );
  }

  return (
    <div className="group/desc flex min-w-0 items-center gap-1.5">
      <button
        type="button"
        onClick={start}
        disabled={readOnly}
        title={readOnly ? undefined : "Click to edit"}
        className={`min-w-0 truncate text-left text-xs transition-colors ${
          custom ? "text-zinc-200" : "text-zinc-500"
        } ${readOnly ? "cursor-default" : "hover:text-zinc-100"}`}
      >
        {shown}
      </button>
      {!readOnly && !custom && (
        <Pencil size={11} className="shrink-0 text-zinc-700 opacity-0 transition-opacity group-hover/desc:opacity-100" aria-hidden="true" />
      )}
      {!readOnly && custom && (
        <button
          type="button"
          onClick={() => onSave("")}
          className="shrink-0 text-zinc-600 opacity-0 transition-opacity hover:text-zinc-300 group-hover/desc:opacity-100"
          title="Reset to the generated description"
          aria-label={`Reset description for ${field.path}`}
        >
          <RotateCcw size={11} />
        </button>
      )}
    </div>
  );
}

/** Flat dotted-path field list with inline-editable descriptions. */
export default function FieldTable({
  fields,
  descriptions,
  onDescriptionChange,
  readOnly,
  hasOutput,
}: FieldTableProps) {
  return (
    <div className="flex h-full w-full flex-col overflow-y-auto p-2">
      <div className="sticky top-0 z-10 grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,1.4fr)] gap-3 border-b border-zinc-900 bg-zinc-950 px-4 pb-3 pt-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
        <div>Field</div>
        <div>Type</div>
        <div>Description</div>
      </div>

      {fields.length === 0 ? (
        <div className="empty-state flex h-full flex-1 items-center justify-center px-6 text-center text-sm text-zinc-600">
          {hasOutput ? "No matching fields found" : "Paste JSON and click generate"}
        </div>
      ) : (
        fields.map((field, index) => (
          <div
            key={field.path}
            style={{ "--row-index": Math.min(index, 30) } as CSSProperties}
            className="field-row grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.8fr)_minmax(0,1.4fr)] items-center gap-3 border-b border-zinc-900/60 px-4 py-3 text-sm transition-colors hover:bg-zinc-900/20"
          >
            <div className="flex min-w-0 items-center gap-1.5 font-mono text-zinc-200" title={field.path}>
              <span className="truncate" style={{ paddingLeft: `${Math.min(field.depth, 6) * 10}px` }}>
                {field.path}
              </span>
              {field.optional && (
                <span className="shrink-0 rounded border border-zinc-700 px-1 text-[10px] font-sans text-zinc-500" title="Missing in some items">
                  optional
                </span>
              )}
            </div>
            <div className="min-w-0">
              <span
                className={`inline-block max-w-full truncate rounded border px-2 py-0.5 align-middle font-mono text-xs ${KIND_STYLES[field.kind]}`}
                title={field.type}
              >
                {field.type}
              </span>
            </div>
            <DescriptionCell
              field={field}
              custom={descriptions[field.path]}
              onSave={(value) => onDescriptionChange(field.path, value)}
              readOnly={readOnly}
            />
          </div>
        ))
      )}
    </div>
  );
}
