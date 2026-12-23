import type { DocOptions } from "./types";

const KEY = "cleandocs:draft:v1";

export interface Draft {
  json: string;
  title: string;
  options: DocOptions;
  descriptions: Record<string, string>;
  /** Saved doc this draft belongs to, if any. */
  docId: string | null;
}

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<Draft>;
    if (typeof value.json !== "string") return null;
    return {
      json: value.json,
      title: typeof value.title === "string" ? value.title : "",
      options: value.options ?? {},
      descriptions: value.descriptions ?? {},
      docId: typeof value.docId === "string" ? value.docId : null,
    };
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Storage full or disabled: drafts are a convenience, so ignore.
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
