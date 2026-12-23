import { z } from "zod";
import type { Endpoint } from "./endpoint.ts";

const jsonSchema = (schema: z.ZodType, io: "input" | "output") => {
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { io, unrepresentable: "any" }) as Record<string, unknown>;
  return rest;
};

const problem = {
  type: "object",
  required: ["title", "status", "code"],
  properties: { title: { type: "string" }, status: { type: "integer" }, code: { type: "string" }, errors: { type: "array", items: { type: "object", properties: { field: { type: "string" }, message: { type: "string" } } } } },
};

/** The document is made from the endpoints themselves, so it cannot describe something else. */
export function openApi(endpoints: Endpoint[], publicUrl: string): object {
  const paths: Record<string, Record<string, object>> = {};
  for (const definition of endpoints) {
    const parameters: object[] = [...definition.path.matchAll(/:(\w+)/g)].map(([, name]) => ({ name, in: "path", required: true, schema: { type: "string" } }));
    if (definition.query) {
      const { properties = {}, required = [] } = jsonSchema(definition.query, "input") as { properties?: Record<string, { description?: string }>; required?: string[] };
      for (const [name, schema] of Object.entries(properties)) parameters.push({ name, in: "query", required: required.includes(name), description: schema.description, schema });
    }
    const { status, description, schema } = definition.success;
    paths[definition.path.replace(/:(\w+)/g, "{$1}")] = {
      ...paths[definition.path.replace(/:(\w+)/g, "{$1}")],
      [definition.method]: {
        tags: [definition.tag],
        summary: definition.summary,
        description: definition.description,
        operationId: `${definition.method}${definition.path.replace(/[/:-]+(\w)/g, (_, letter: string) => letter.toUpperCase())}`,
        security: definition.access === "public" ? [] : definition.access === "data" ? [{ accessToken: [] }, { apiKey: [] }] : [{ accessToken: [] }],
        parameters: parameters.length > 0 ? parameters : undefined,
        requestBody: definition.body && { required: true, content: { "application/json": { schema: jsonSchema(definition.body, "input") } } },
        responses: {
          [status]: { description, content: schema && { "application/json": { schema: jsonSchema(schema, "output") } } },
          default: { description: ["A problem", ...Object.entries(definition.problems ?? {}).map(([code, text]) => `\`${code}\`: ${text}`)].join(". "), content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } } },
        },
      },
    };
  }
  return {
    openapi: "3.1.0",
    info: { title: "Nawl", version: "2.0.0", description: "Tasks, projects and the sync protocol of Nawl." },
    servers: [{ url: `${publicUrl.replace(/\/$/, "")}/api/v1` }],
    paths,
    components: {
      schemas: { Problem: problem },
      securitySchemes: {
        accessToken: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "From signing in. Works for five minutes." },
        apiKey: { type: "http", scheme: "bearer", description: "From the settings page. Starts with nawl_." },
      },
    },
  };
}
