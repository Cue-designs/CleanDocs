/**
 * Turns a parsed JSON value into TypeScript declarations and a flat list of
 * documented fields. Pure and synchronous, so it runs the same in the browser,
 * on share pages and in tests.
 */

export type DeclarationStyle = "interface" | "type";

export interface GenerateOptions {
  /** Name of the top-level type. */
  rootName: string;
  style: DeclarationStyle;
  exportTypes: boolean;
  readonly: boolean;
  /** User-written descriptions keyed by field path; emitted as JSDoc. */
  descriptions: Record<string, string>;
}

export type FieldKind =
  | "string"
  | "number"
  | "boolean"
  | "null"
  | "object"
  | "array"
  | "union"
  | "unknown";

export interface FieldRow {
  /** Dotted path, e.g. `user.address.city` or `orders[].id`. */
  path: string;
  /** Last path segment, e.g. `city`. */
  key: string;
  type: string;
  kind: FieldKind;
  optional: boolean;
  depth: number;
  /** Auto-generated description (before any user override). */
  autoDescription: string;
}

export interface GenerateResult {
  code: string;
  fields: FieldRow[];
  typeNames: string[];
}

export const DEFAULT_OPTIONS: GenerateOptions = {
  rootName: "RootObject",
  style: "interface",
  exportTypes: false,
  readonly: false,
  descriptions: {},
};

const MAX_DEPTH = 64;

type StringFormat =
  | "date-time"
  | "date"
  | "email"
  | "url"
  | "uuid"
  | "hex-color";

type PrimitiveShape =
  | { kind: "string"; format: StringFormat | null }
  | { kind: "number"; integer: boolean }
  | { kind: "boolean" }
  | { kind: "null" };

interface ObjectField {
  shape: Shape;
  optional: boolean;
}

interface ObjectShape {
  kind: "object";
  fields: Map<string, ObjectField>;
}

interface ArrayShape {
  kind: "array";
  /** `null` when every sampled array was empty. */
  item: Shape | null;
}

interface UnionShape {
  kind: "union";
  members: Shape[];
}

type Shape =
  | PrimitiveShape
  | ObjectShape
  | ArrayShape
  | UnionShape
  | { kind: "unknown" };

/* ------------------------------------------------------------------ */
/* Inference                                                           */
/* ------------------------------------------------------------------ */

const FORMAT_PATTERNS: [StringFormat, RegExp][] = [
  [
    "date-time",
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/,
  ],
  ["date", /^\d{4}-\d{2}-\d{2}$/],
  ["uuid", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ["email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ["url", /^https?:\/\/[^\s]+$/i],
  ["hex-color", /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i],
];

function detectFormat(value: string): StringFormat | null {
  for (const [format, pattern] of FORMAT_PATTERNS) {
    if (pattern.test(value)) return format;
  }
  return null;
}

function infer(value: unknown, depth: number): Shape {
  if (depth > MAX_DEPTH) return { kind: "unknown" };
  if (value === null) return { kind: "null" };
  switch (typeof value) {
    case "string":
      return { kind: "string", format: detectFormat(value) };
    case "number":
      return { kind: "number", integer: Number.isInteger(value) };
    case "boolean":
      return { kind: "boolean" };
    case "object": {
      if (Array.isArray(value)) {
        let item: Shape | null = null;
        for (const element of value) {
          const shape = infer(element, depth + 1);
          item = item ? combine([item, shape]) : shape;
        }
        return { kind: "array", item };
      }
      const fields = new Map<string, ObjectField>();
      for (const [key, child] of Object.entries(value)) {
        fields.set(key, { shape: infer(child, depth + 1), optional: false });
      }
      return { kind: "object", fields };
    }
    default:
      return { kind: "unknown" };
  }
}

function mergeObjects(a: ObjectShape, b: ObjectShape): ObjectShape {
  const fields = new Map<string, ObjectField>();
  for (const [key, field] of a.fields) {
    const other = b.fields.get(key);
    fields.set(
      key,
      other
        ? {
            shape: combine([field.shape, other.shape]),
            optional: field.optional || other.optional,
          }
        : { shape: field.shape, optional: true },
    );
  }
  for (const [key, field] of b.fields) {
    if (!a.fields.has(key)) {
      fields.set(key, { shape: field.shape, optional: true });
    }
  }
  return { kind: "object", fields };
}

/** Merges shapes into one, folding objects together and deduping primitives. */
function combine(shapes: Shape[]): Shape {
  let str: Extract<PrimitiveShape, { kind: "string" }> | null = null;
  let num: Extract<PrimitiveShape, { kind: "number" }> | null = null;
  let bool = false;
  let nul = false;
  let unknown = false;
  let obj: ObjectShape | null = null;
  let arr: ArrayShape | null = null;

  const visit = (shape: Shape) => {
    switch (shape.kind) {
      case "union":
        shape.members.forEach(visit);
        break;
      case "string":
        str = str
          ? {
              kind: "string",
              format: str.format === shape.format ? str.format : null,
            }
          : shape;
        break;
      case "number":
        num = num
          ? { kind: "number", integer: num.integer && shape.integer }
          : shape;
        break;
      case "boolean":
        bool = true;
        break;
      case "null":
        nul = true;
        break;
      case "unknown":
        unknown = true;
        break;
      case "object":
        obj = obj ? mergeObjects(obj, shape) : shape;
        break;
      case "array": {
        if (!arr) {
          arr = shape;
        } else if (!arr.item) {
          arr = shape;
        } else if (shape.item) {
          arr = { kind: "array", item: combine([arr.item, shape.item]) };
        }
        break;
      }
    }
  };
  shapes.forEach(visit);

  if (unknown) return { kind: "unknown" };

  const members: Shape[] = [];
  if (str) members.push(str);
  if (num) members.push(num);
  if (bool) members.push({ kind: "boolean" });
  if (obj) members.push(obj);
  if (arr) members.push(arr);
  if (nul) members.push({ kind: "null" });

  if (members.length === 0) return { kind: "unknown" };
  if (members.length === 1) return members[0];
  return { kind: "union", members };
}

/* ------------------------------------------------------------------ */
/* Naming                                                              */
/* ------------------------------------------------------------------ */

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export function toPascalCase(input: string): string {
  const words = input
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  let name = words
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
  if (!name) name = "Item";
  if (/^[0-9]/.test(name)) name = `Type${name}`;
  return name;
}

export function singularize(word: string): string {
  if (/ies$/i.test(word) && word.length > 3) return word.slice(0, -3) + "y";
  if (/(s|x|z|ch|sh)es$/i.test(word)) return word.slice(0, -2);
  if (/(us|is|ss)$/i.test(word)) return word;
  if (/s$/i.test(word) && word.length > 1) return word.slice(0, -1);
  return word;
}

/** Turns a user-supplied root name into a valid TypeScript identifier. */
export function sanitizeTypeName(input: string): string {
  const trimmed = input.trim();
  if (IDENTIFIER.test(trimmed) && !trimmed.includes("$")) {
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  }
  return toPascalCase(trimmed || DEFAULT_OPTIONS.rootName);
}

function propertyKey(key: string): string {
  return IDENTIFIER.test(key) ? key : JSON.stringify(key);
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

interface Declaration {
  name: string;
  shape: ObjectShape;
  /** Path of the first field that uses this declaration ("" for root). */
  path: string;
}

class Generator {
  private declarations: Declaration[] = [];
  private bySignature = new Map<string, string>();
  private usedNames = new Set<string>();
  private signatures = new WeakMap<Shape, string>();
  readonly fields: FieldRow[] = [];
  private readonly options: GenerateOptions;

  constructor(options: GenerateOptions) {
    this.options = options;
  }

  /** Structural signature, used to reuse one declaration for identical shapes. */
  private signature(shape: Shape): string {
    const cached = this.signatures.get(shape);
    if (cached) return cached;
    let sig: string;
    switch (shape.kind) {
      case "object":
        sig = `{${[...shape.fields]
          .map(
            ([key, f]) =>
              `${JSON.stringify(key)}${f.optional ? "?" : ""}:${this.signature(f.shape)}`,
          )
          .join(",")}}`;
        break;
      case "array":
        sig = `[${shape.item ? this.signature(shape.item) : ""}]`;
        break;
      case "union":
        sig = shape.members.map((m) => this.signature(m)).join("|");
        break;
      default:
        sig = shape.kind;
    }
    this.signatures.set(shape, sig);
    return sig;
  }

  private uniqueName(base: string): string {
    let name = base;
    let counter = 2;
    while (this.usedNames.has(name)) name = `${base}${counter++}`;
    this.usedNames.add(name);
    return name;
  }

  /** Returns the declaration name for an object shape, registering it once. */
  private register(shape: ObjectShape, nameHint: string, path: string): string {
    const sig = this.signature(shape);
    const existing = this.bySignature.get(sig);
    if (existing) return existing;
    const name = this.uniqueName(nameHint);
    this.bySignature.set(sig, name);
    this.declarations.push({ name, shape, path });
    return name;
  }

  /** Renders a shape as a type expression, declaring nested objects. */
  typeOf(shape: Shape, nameHint: string, path: string): string {
    switch (shape.kind) {
      case "string":
      case "number":
      case "boolean":
      case "null":
      case "unknown":
        return shape.kind;
      case "object":
        if (shape.fields.size === 0) return "Record<string, unknown>";
        return this.register(shape, nameHint, path);
      case "array": {
        if (!shape.item) return "unknown[]";
        const item = this.typeOf(shape.item, itemName(nameHint), `${path}[]`);
        return shape.item.kind === "union" ? `(${item})[]` : `${item}[]`;
      }
      case "union":
        return shape.members
          .map((member) => this.typeOf(member, nameHint, path))
          .join(" | ");
    }
  }

  /**
   * Type expression for a shape once rendering is done. Objects resolve
   * through the signature table, so shapes that were deduplicated into an
   * existing declaration still get the right name.
   */
  private expression(shape: Shape): string {
    switch (shape.kind) {
      case "object":
        if (shape.fields.size === 0) return "Record<string, unknown>";
        return this.bySignature.get(this.signature(shape)) ?? "unknown";
      case "array": {
        if (!shape.item) return "unknown[]";
        const item = this.expression(shape.item);
        return shape.item.kind === "union" ? `(${item})[]` : `${item}[]`;
      }
      case "union":
        return shape.members.map((m) => this.expression(m)).join(" | ");
      default:
        return shape.kind;
    }
  }

  /** Walks the shape and records one row per field (call after render). */
  collectFields(shape: Shape, path: string, depth: number) {
    const objects: ObjectShape[] = [];
    const visit = (s: Shape) => {
      if (s.kind === "object") objects.push(s);
      else if (s.kind === "union") s.members.forEach(visit);
      else if (s.kind === "array" && s.item) {
        this.collectFields(s.item, `${path}[]`, depth);
      }
    };
    visit(shape);

    for (const object of objects) {
      for (const [key, field] of object.fields) {
        const fieldPath = path ? `${path}.${key}` : key;
        const type = this.expression(field.shape);
        this.fields.push({
          path: fieldPath,
          key,
          type,
          kind: field.shape.kind,
          optional: field.optional,
          depth,
          autoDescription: describe(key, field.shape, type),
        });
        this.collectFields(field.shape, fieldPath, depth + 1);
      }
    }
  }

  render(root: Shape): string {
    const { rootName, style, exportTypes } = this.options;
    const prefix = exportTypes ? "export " : "";
    const blocks: string[] = [];

    if (root.kind === "object" && root.fields.size > 0) {
      this.register(root, rootName, "");
    } else {
      const alias = this.uniqueName(rootName);
      const hint = root.kind === "array" ? rootName : `${rootName}Value`;
      const expression = this.typeOf(root, hint, "");
      blocks.push(`${prefix}type ${alias} = ${expression};`);
    }

    // Declarations can register more declarations while rendering, so walk
    // the list by index instead of iterating a snapshot.
    for (let i = 0; i < this.declarations.length; i++) {
      blocks.push(this.renderDeclaration(this.declarations[i], prefix, style));
    }
    return blocks.join("\n\n");
  }

  private renderDeclaration(
    declaration: Declaration,
    prefix: string,
    style: DeclarationStyle,
  ): string {
    const { readonly, descriptions } = this.options;
    const lines: string[] = [];
    for (const [key, field] of declaration.shape.fields) {
      const fieldPath = declaration.path ? `${declaration.path}.${key}` : key;
      const type = this.typeOf(field.shape, toPascalCase(key), fieldPath);
      const doc = descriptions[fieldPath]?.trim();
      if (doc) lines.push(`  /** ${doc.replace(/\*\//g, "*\\/")} */`);
      lines.push(
        `  ${readonly ? "readonly " : ""}${propertyKey(key)}${field.optional ? "?" : ""}: ${type};`,
      );
    }
    const body = lines.join("\n");
    return style === "interface"
      ? `${prefix}interface ${declaration.name} {\n${body}\n}`
      : `${prefix}type ${declaration.name} = {\n${body}\n};`;
  }

  get typeNames(): string[] {
    return [...this.usedNames];
  }
}

function itemName(nameHint: string): string {
  const singular = singularize(nameHint);
  return singular === nameHint ? `${nameHint}Item` : singular;
}

/* ------------------------------------------------------------------ */
/* Descriptions                                                        */
/* ------------------------------------------------------------------ */

const FORMAT_DESCRIPTIONS: Record<StringFormat, string> = {
  "date-time": "ISO 8601 date-time",
  date: "ISO 8601 date (YYYY-MM-DD)",
  email: "Email address",
  url: "URL",
  uuid: "UUID",
  "hex-color": "Hex colour",
};

function humanize(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .trim()
    .toLowerCase();
}

function describeByKey(key: string, shape: Shape): string | null {
  const normalized = key.replace(/[_\-\s]/g, "").toLowerCase();
  const isBoolean = shape.kind === "boolean";

  if (normalized === "id" || normalized === "uuid" || normalized === "guid") {
    return "Unique identifier";
  }
  const reference = key.match(/^(.+?)(?:Id|ID|[_-]id)$/);
  if (reference) {
    return `Identifier of the related ${humanize(reference[1])}`;
  }
  const timestamps: Record<string, string> = {
    createdat: "Creation timestamp",
    created: "Creation timestamp",
    updatedat: "Last update timestamp",
    updated: "Last update timestamp",
    modifiedat: "Last update timestamp",
    deletedat: "Deletion timestamp",
    timestamp: "Timestamp",
    expiresat: "Expiry timestamp",
  };
  if (timestamps[normalized]) {
    const base = timestamps[normalized];
    if (shape.kind === "number") return `${base} (Unix epoch)`;
    return base;
  }
  if (isBoolean) {
    const match = key.match(/^(is|has|can|should|was|will)[_-]?(.+)$/i);
    if (match) {
      const verb = match[1].toLowerCase();
      const rest = humanize(match[2]);
      return verb === "is" ? `Whether it is ${rest}` : `Whether it ${verb} ${rest}`;
    }
    return `Whether ${humanize(key)}`;
  }
  const exact: Record<string, string> = {
    name: "Display name",
    title: "Title",
    description: "Description text",
    email: "Email address",
    status: "Status value",
    type: "Type discriminator",
    code: "Code value",
    message: "Human-readable message",
    url: "URL",
    href: "URL",
    link: "URL",
    avatar: "Avatar image",
    image: "Image",
    price: "Price",
    amount: "Amount",
    currency: "Currency code",
    count: "Count",
    total: "Total",
    page: "Page number",
    limit: "Page size limit",
    offset: "Result offset",
    token: "Token",
    version: "Version",
    tags: "List of tags",
    data: "Response payload",
    meta: "Metadata",
    metadata: "Metadata",
    error: "Error details",
    errors: "List of errors",
  };
  return exact[normalized] ?? null;
}

function describe(key: string, shape: Shape, type: string): string {
  if (shape.kind === "union" && shape.members.length === 2) {
    const other = shape.members.find((m) => m.kind !== "null");
    if (other && shape.members.some((m) => m.kind === "null")) {
      const base = describe(key, other, type.replace(/ \| null$/, ""));
      return `${base}, or null`;
    }
  }
  const byKey = describeByKey(key, shape);
  if (byKey) return byKey;
  switch (shape.kind) {
    case "string":
      return shape.format ? FORMAT_DESCRIPTIONS[shape.format] : "Text value";
    case "number":
      return shape.integer ? "Integer value" : "Numeric value";
    case "boolean":
      return "True/false flag";
    case "null":
      return "Always null in this sample";
    case "object":
      return shape.fields.size === 0
        ? "Empty object in this sample"
        : `Nested ${type} object`;
    case "array":
      if (!shape.item) return "Empty list in this sample (item type unknown)";
      return `List of ${type.replace(/\[\]$/, "").replace(/^\((.*)\)$/, "$1")} items`;
    case "union":
      return `One of: ${type}`;
    case "unknown":
      return "Unknown type";
  }
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export function generate(
  value: unknown,
  options: Partial<GenerateOptions> = {},
): GenerateResult {
  // Resolve field by field so `undefined` values fall back to the defaults.
  const resolved: GenerateOptions = {
    rootName: sanitizeTypeName(options.rootName || DEFAULT_OPTIONS.rootName),
    style: options.style ?? DEFAULT_OPTIONS.style,
    exportTypes: options.exportTypes ?? DEFAULT_OPTIONS.exportTypes,
    readonly: options.readonly ?? DEFAULT_OPTIONS.readonly,
    descriptions: options.descriptions ?? {},
  };
  const shape = infer(value, 0);
  const generator = new Generator(resolved);
  const code = generator.render(shape);
  generator.collectFields(shape, "", 0);
  return { code, fields: generator.fields, typeNames: generator.typeNames };
}

/** Parses a JSON string and generates output; throws on invalid JSON. */
export function generateFromJson(
  json: string,
  options: Partial<GenerateOptions> = {},
): GenerateResult {
  return generate(JSON.parse(json), options);
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\n/g, " ");
}

/** Renders the field list as a GitHub-flavoured Markdown document. */
export function toMarkdown(
  title: string,
  fields: FieldRow[],
  descriptions: Record<string, string>,
  code?: string,
): string {
  const lines = [
    `# ${title.trim() || "API response"}`,
    "",
    "| Field | Type | Required | Description |",
    "| --- | --- | --- | --- |",
  ];
  for (const field of fields) {
    const description = descriptions[field.path]?.trim() || field.autoDescription;
    lines.push(
      `| \`${escapeMarkdownCell(field.path)}\` | \`${escapeMarkdownCell(field.type)}\` | ${field.optional ? "No" : "Yes"} | ${escapeMarkdownCell(description)} |`,
    );
  }
  if (code) {
    lines.push("", "## TypeScript", "", "```ts", code, "```");
  }
  return `${lines.join("\n")}\n`;
}
