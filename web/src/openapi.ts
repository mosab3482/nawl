/** Just enough of OpenAPI 3.1 to read the document that our own server writes. */
export interface Schema {
  type?: string | string[];
  description?: string;
  format?: string;
  enum?: (string | number)[];
  const?: string | number | boolean;
  default?: unknown;
  anyOf?: Schema[];
  items?: Schema;
  properties?: Record<string, Schema>;
  additionalProperties?: Schema | boolean;
  required?: string[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
}

export interface Operation {
  tags: string[];
  summary: string;
  description?: string;
  operationId: string;
  security: Record<string, []>[];
  parameters?: { name: string; in: "path" | "query"; required: boolean; description?: string; schema: Schema }[];
  requestBody?: { content: { "application/json": { schema: Schema } } };
  responses: Record<string, { description: string; content?: { "application/json"?: { schema: Schema } } }>;
}

export interface OpenApi {
  servers: { url: string }[];
  paths: Record<string, Record<string, Operation>>;
}

const FORMATS: Record<string, string> = { date: "day", "date-time": "moment", email: "email" };
const nullable = (schema: Schema): [Schema[], boolean] => {
  const options = schema.anyOf ?? (Array.isArray(schema.type) ? schema.type.map((type) => ({ ...schema, type })) : [schema]);
  const rest = options.filter((option) => option.type !== "null");
  return [rest, rest.length < options.length];
};

/** A type in a few words: “day or null”, “integer, 1 to 200”, “list of string”. */
export function typeOf(schema: Schema): string {
  const [options, orNull] = nullable(schema);
  const names = options.flatMap((option): string[] => {
    if (option.const !== undefined) return [JSON.stringify(option.const)];
    if (option.enum) return option.enum.map((value) => JSON.stringify(value));
    if (option.type === "array") return [`list of ${option.items?.properties ? "objects" : typeOf(option.items ?? {})}`];
    if (option.type === "integer" || option.type === "number") {
      const known = option.minimum !== undefined && option.maximum !== undefined && option.maximum < Number.MAX_SAFE_INTEGER;
      return [known ? `${option.type}, ${option.minimum} to ${option.maximum}` : option.type];
    }
    return [FORMATS[option.format ?? ""] ?? (option.type as string | undefined) ?? "any value"];
  });
  if (orNull) names.push("null");
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0]!;
}

/** Realistic values for the names that this API uses. Anything else falls back to its type. */
const SAMPLES: Record<string, unknown> = {
  id: "0199f3c2-6d1e-7b40", title: "Send the report", text: "Send the report tomorrow 4pm #work ~45m", name: "Work", due: "2026-05-31", doneOn: null, doneAt: null, deletedAt: null, archivedAt: null,
  time: "16:00", estimate: 45, priority: 1, repeat: null, notes: "", tags: ["phone"], waitsFor: [], parentId: null, projectId: "0199f3c2-88a0-7c11", order: "V", next: null, blocked: false,
  email: "you@example.com", password: "ten or more characters", newPassword: "ten or more characters", currentPassword: "your password now", code: "204816", language: "en", snapshot: undefined,
};

export function sampleOf(schema: Schema, name = ""): unknown {
  const [options, orNull] = nullable(schema);
  const option = options[0] ?? {};
  if (!option.properties && name in SAMPLES && !(name === "time" && option.type !== "string")) return SAMPLES[name];
  if (option.properties) return Object.fromEntries(Object.entries(option.properties).map(([key, value]) => [key, sampleOf(value, key)]).filter(([, value]) => value !== undefined));
  if (option.type === "array") return [sampleOf(option.items ?? {}, "")];
  if (option.default !== undefined) return option.default;
  if (option.const !== undefined) return option.const;
  if (option.enum) return option.enum[0];
  if (option.format === "date-time") return "2026-05-30T09:41:00.000Z";
  if (option.format === "date") return "2026-05-31";
  if (option.type === "integer" || option.type === "number") return Math.max(option.minimum ?? 1, 1);
  if (option.type === "boolean") return true;
  if (option.type === "object") return {};
  return orNull ? null : "...";
}

/** One operation as a command that can be pasted into a terminal. */
export function curlOf(server: string, method: string, path: string, operation: Operation): string {
  const lines = [`curl ${method === "get" ? "" : `-X ${method.toUpperCase()} `}${server}${path.replace(/\{(\w+)\}/g, String(SAMPLES.id))}`];
  if (operation.security.length > 0) lines.push(`-H "Authorization: Bearer ${operation.security.some((way) => "apiKey" in way) ? "nawl_..." : "$ACCESS_TOKEN"}"`);
  const body = operation.requestBody?.content["application/json"].schema;
  if (body) lines.push('-H "Content-Type: application/json"', `-d '${JSON.stringify(sampleOf(body), null, 2)}'`);
  return lines.join(" \\\n  ");
}

/** `code`: text. `code`: text → pairs. */
export const problemsOf = (operation: Operation) => [...(operation.responses.default?.description ?? "").matchAll(/`(\w+)`: (.+?)(?=\. `|$)/g)].map(([, code, text]) => [code!, text!] as const);
