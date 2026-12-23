import type { DocOptions } from "../../lib/types";

interface OptionsBarProps {
  options: DocOptions;
  onChange: (options: DocOptions) => void;
  disabled: boolean;
}

function Toggle({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <label className={`flex items-center gap-1.5 text-xs ${disabled ? "text-zinc-600" : "text-zinc-400"}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-3.5 w-3.5 accent-emerald-500"
      />
      {label}
    </label>
  );
}

/** TypeScript output options: root name, interface/type, export, readonly. */
export default function OptionsBar({ options, onChange, disabled }: OptionsBarProps) {
  const style = options.style ?? "interface";
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-zinc-900 bg-zinc-900/20 px-3 py-2">
      <label className="flex items-center gap-2 text-xs text-zinc-400">
        Root
        <input
          value={options.rootName ?? ""}
          onChange={(event) => onChange({ ...options, rootName: event.target.value })}
          placeholder="RootObject"
          maxLength={100}
          disabled={disabled}
          spellCheck={false}
          className="w-32 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-200 outline-none focus:border-emerald-500/50 disabled:opacity-50"
        />
      </label>
      <div className="flex overflow-hidden rounded border border-zinc-800 text-xs" role="group" aria-label="Declaration style">
        {(["interface", "type"] as const).map((value) => (
          <button
            key={value}
            type="button"
            disabled={disabled}
            aria-pressed={style === value}
            onClick={() => onChange({ ...options, style: value })}
            className={`px-2.5 py-1 font-mono transition-colors ${
              style === value ? "bg-emerald-500/15 text-emerald-300" : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            {value}
          </button>
        ))}
      </div>
      <Toggle
        label="export"
        checked={options.exportTypes ?? false}
        onChange={(exportTypes) => onChange({ ...options, exportTypes })}
        disabled={disabled}
      />
      <Toggle
        label="readonly"
        checked={options.readonly ?? false}
        onChange={(readonly) => onChange({ ...options, readonly })}
        disabled={disabled}
      />
    </div>
  );
}
