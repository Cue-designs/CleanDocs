import { describe, expect, it } from "vitest";
import {
  generate,
  generateFromJson,
  sanitizeTypeName,
  singularize,
  toMarkdown,
  toPascalCase,
} from "./json-to-ts";

describe("generate", () => {
  it("creates nested interfaces like the README example", () => {
    const { code } = generate({
      status: "success",
      user: { id: 2048, name: "Ada Lovelace", verified: true },
    });
    expect(code).toBe(
      [
        "interface RootObject {",
        "  status: string;",
        "  user: User;",
        "}",
        "",
        "interface User {",
        "  id: number;",
        "  name: string;",
        "  verified: boolean;",
        "}",
      ].join("\n"),
    );
  });

  it("merges array items and marks missing keys optional", () => {
    const { code } = generate({
      orders: [
        { id: 1, note: null },
        { id: 2, note: "gift", coupon: "XMAS" },
      ],
    });
    expect(code).toContain("orders: Order[];");
    expect(code).toContain("note: string | null;");
    expect(code).toContain("coupon?: string;");
    expect(code).not.toContain("id?:");
  });

  it("handles mixed, empty and nested arrays", () => {
    const { code } = generate({
      mixed: [1, "a", null],
      empty: [],
      matrix: [
        [1, 2],
        [3, 4],
      ],
      tags: [],
    });
    expect(code).toContain("mixed: (string | number | null)[];");
    expect(code).toContain("empty: unknown[];");
    expect(code).toContain("matrix: number[][];");
  });

  it("fills in empty arrays from later samples", () => {
    const { code } = generate([{ tags: [] }, { tags: ["a"] }]);
    expect(code).toContain("tags: string[];");
  });

  it("reuses one declaration for identical shapes", () => {
    const { code, fields } = generate({
      billing: { street: "1 Main", city: "A" },
      shipping: { street: "2 Main", city: "B" },
    });
    expect(code.match(/interface Billing/g)).toHaveLength(1);
    expect(code).toContain("shipping: Billing;");
    expect(fields.find((f) => f.path === "shipping.city")?.type).toBe("string");
  });

  it("gives different shapes with the same name unique names", () => {
    const { code } = generate({
      user: { id: 1 },
      team: { user: { name: "x" } },
    });
    expect(code).toContain("interface User {");
    expect(code).toContain("interface User2 {");
  });

  it("quotes keys that are not valid identifiers", () => {
    const { code } = generate({ "content-type": "json", "1st": 1, ok: true });
    expect(code).toContain('"content-type": string;');
    expect(code).toContain('"1st": number;');
    expect(code).toContain("  ok: boolean;");
  });

  it("uses Record for empty objects", () => {
    expect(generate({ meta: {} }).code).toContain(
      "meta: Record<string, unknown>;",
    );
    expect(generate({}).code).toBe(
      "type RootObject = Record<string, unknown>;",
    );
  });

  it("aliases array and primitive roots", () => {
    expect(generate([{ a: 1 }], { rootName: "Users" }).code).toBe(
      ["type Users = User[];", "", "interface User {", "  a: number;", "}"].join(
        "\n",
      ),
    );
    expect(generate(42).code).toBe("type RootObject = number;");
    expect(generate(null).code).toBe("type RootObject = null;");
  });

  it("supports type style, export and readonly", () => {
    const { code } = generate(
      { a: 1, b: { c: "x" } },
      { style: "type", exportTypes: true, readonly: true, rootName: "Payload" },
    );
    expect(code).toContain("export type Payload = {");
    expect(code).toContain("  readonly a: number;");
    expect(code).toContain("export type B = {");
    expect(code).toContain("};");
    expect(code).not.toContain("interface");
  });

  it("treats undefined options as defaults", () => {
    const { code } = generate(
      { a: 1 },
      { style: undefined, exportTypes: undefined, readonly: undefined, rootName: "" },
    );
    expect(code).toBe("interface RootObject {\n  a: number;\n}");
  });

  it("emits custom descriptions as JSDoc and escapes comment endings", () => {
    const { code } = generate(
      { user: { name: "x" } },
      { descriptions: { "user.name": "Full name */ evil" } },
    );
    expect(code).toContain("  /** Full name *\\/ evil */\n  name: string;");
  });

  it("stops at a safe depth on deeply nested input", () => {
    let value: unknown = 1;
    for (let i = 0; i < 500; i++) value = { next: value };
    expect(() => generate(value)).not.toThrow();
  });
});

describe("fields", () => {
  const { fields } = generate({
    id: "0b9d6f2e-7c1a-4b8e-9f3d-2a1c5e6b7d8f",
    userId: 7,
    createdAt: "2024-05-01T10:00:00Z",
    birthday: "1990-01-31",
    contact: "ada@example.com",
    homepage: "https://example.com",
    color: "#10b981",
    isActive: true,
    score: 1.5,
    items: [{ sku: "A" }],
    parent: null,
  });
  const byPath = Object.fromEntries(fields.map((f) => [f.path, f]));

  it("lists flat dotted paths, including array items", () => {
    expect(fields.map((f) => f.path)).toContain("items[].sku");
    expect(byPath["items"].type).toBe("Item[]");
    expect(byPath["items[].sku"].depth).toBe(1);
  });

  it("writes smart descriptions", () => {
    expect(byPath.id.autoDescription).toBe("Unique identifier");
    expect(byPath.userId.autoDescription).toBe(
      "Identifier of the related user",
    );
    expect(byPath.createdAt.autoDescription).toBe("Creation timestamp");
    expect(byPath.birthday.autoDescription).toBe("ISO 8601 date (YYYY-MM-DD)");
    expect(byPath.contact.autoDescription).toBe("Email address");
    expect(byPath.homepage.autoDescription).toBe("URL");
    expect(byPath.color.autoDescription).toBe("Hex colour");
    expect(byPath.isActive.autoDescription).toBe("Whether it is active");
    expect(byPath.score.autoDescription).toBe("Numeric value");
    expect(byPath.parent.autoDescription).toBe("Always null in this sample");
  });
});

describe("helpers", () => {
  it("converts names to PascalCase", () => {
    expect(toPascalCase("user_profile")).toBe("UserProfile");
    expect(toPascalCase("userProfile")).toBe("UserProfile");
    expect(toPascalCase("content-type")).toBe("ContentType");
    expect(toPascalCase("1st")).toBe("Type1st");
    expect(toPascalCase("")).toBe("Item");
  });

  it("singularizes common plurals", () => {
    expect(singularize("Users")).toBe("User");
    expect(singularize("Categories")).toBe("Category");
    expect(singularize("Addresses")).toBe("Address");
    expect(singularize("Status")).toBe("Status");
    expect(singularize("Data")).toBe("Data");
  });

  it("sanitizes custom root names", () => {
    expect(sanitizeTypeName("userResponse")).toBe("UserResponse");
    expect(sanitizeTypeName("users response")).toBe("UsersResponse");
    expect(sanitizeTypeName("   ")).toBe("RootObject");
  });

  it("throws on invalid JSON", () => {
    expect(() => generateFromJson("{ nope")).toThrow(SyntaxError);
  });

  it("renders a Markdown table with overrides and escaping", () => {
    const { fields, code } = generate({ a: "x", b: 1 });
    const md = toMarkdown("My API", fields, { a: "Pipe | here" }, code);
    expect(md).toContain("# My API");
    expect(md).toContain("| `a` | `string` | Yes | Pipe \\| here |");
    expect(md).toContain("| `b` | `number` | Yes | Integer value |");
    expect(md).toContain("```ts\ninterface RootObject {");
  });
});
