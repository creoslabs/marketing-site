// Strict tool use: with `strict: true` on a tool, the API guarantees the model's answer matches the tool's input schema, so an answer
// can no longer arrive with a list written as a string that does not parse (the "unreadable" frame readings of 17 December 2026).
//
// The API accepts only part of JSON Schema for this (docs: build-with-claude/structured-outputs, "JSON Schema limitations"): every
// object must be closed to extra fields; number, string-length and list-size rules are refused, except a list minimum of 0 or 1. And
// per request, at most 16 fields may have a union type (a type list such as ["string", "null"], or anyOf) and at most 24 may be optional
// (left out of `required`), or the request fails with "Schema is too complex for compilation".
//
// strictSchema returns a copy the API accepts. A list-size rule it drops is kept in the field's description, so the model still reads
// it, and is enforced by the answer's own sanitiser in code. strictSchemaLimits counts what the API caps, so a test can keep each
// tool inside the limits.

export const STRICT_LIMITS = { unionTyped: 16, optional: 24 } as const;

const REFUSED = ["maxItems", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength"] as const;

type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node => !!v && typeof v === "object" && !Array.isArray(v);

function listNote(node: Node): string | null {
  const min = typeof node.minItems === "number" ? node.minItems : null;
  const max = typeof node.maxItems === "number" ? node.maxItems : null;
  const items = (n: number) => `${n} item${n === 1 ? "" : "s"}`;
  if (max !== null && min === max) return `Exactly ${items(max)}.`;
  if (max !== null) return `At most ${items(max)}.`;
  if (min !== null && min > 1) return `At least ${items(min)}.`;
  return null;
}

function strictNode(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictNode);
  if (!isNode(node)) return node;
  const out: Node = {};
  for (const [key, value] of Object.entries(node)) {
    if ((REFUSED as readonly string[]).includes(key)) continue;
    if (key === "minItems" && typeof value === "number" && value > 1) continue;
    if (key === "properties" && isNode(value)) out.properties = Object.fromEntries(Object.entries(value).map(([name, schema]) => [name, strictNode(schema)]));
    else if (key === "items" || key === "anyOf" || key === "allOf" || key === "$defs" || key === "definitions") out[key] = isNode(value) && (key === "$defs" || key === "definitions") ? Object.fromEntries(Object.entries(value).map(([name, schema]) => [name, strictNode(schema)])) : strictNode(value);
    else out[key] = value;
  }
  const note = listNote(node);
  if (note) out.description = typeof out.description === "string" && out.description ? `${out.description} ${note}` : note;
  if (isNode(out.properties)) out.additionalProperties = false;
  return out;
}

export function strictSchema<T>(schema: T): T {
  return strictNode(schema) as T;
}

// What the API counts against its limits, and anything it would refuse.
export function strictSchemaLimits(schema: unknown): { unionTyped: number; optional: number; refused: string[] } {
  let unionTyped = 0;
  let optional = 0;
  const refused: string[] = [];
  const visit = (node: unknown, path: string) => {
    if (Array.isArray(node)) return node.forEach((n, i) => visit(n, `${path}[${i}]`));
    if (!isNode(node)) return;
    for (const key of REFUSED) if (key in node) refused.push(`${path}.${key}`);
    if (typeof node.minItems === "number" && node.minItems > 1) refused.push(`${path}.minItems`);
    if (isNode(node.properties)) {
      if (node.additionalProperties !== false) refused.push(`${path}: object not closed (additionalProperties)`);
      const required = new Set(Array.isArray(node.required) ? (node.required as string[]) : []);
      for (const [name, child] of Object.entries(node.properties)) {
        if (!required.has(name)) optional++;
        if (isNode(child) && ((Array.isArray(child.type) && child.type.length > 1) || Array.isArray(child.anyOf))) unionTyped++;
        visit(child, `${path}.${name}`);
      }
    }
    if ("items" in node) visit(node.items, `${path}[]`);
    for (const key of ["anyOf", "allOf"] as const) if (key in node) visit(node[key], `${path}.${key}`);
  };
  visit(schema, "$");
  return { unionTyped, optional, refused };
}

// Whether an API error is the API refusing a strict tool's schema (a 400 that names the schema), as opposed to anything else. The
// caller then sends the same request once without strict mode, so a schema the API will not compile can never stop analyses.
export function isSchemaRejection(err: unknown): boolean {
  const e = err as { status?: unknown; message?: unknown } | null;
  return !!e && e.status === 400 && typeof e.message === "string" && /\b(?:schema|strict|grammar|too complex|input_schema|additionalProperties)\b/i.test(e.message);
}
