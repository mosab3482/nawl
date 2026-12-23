import type { Request, RequestHandler, Response, Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { z } from "zod";
import { sha256 } from "../auth/crypto.ts";
import { deviceName } from "../auth/sessions.ts";
import { Problem } from "../errors.ts";
import type { Services } from "../services.ts";

/** Who is asking. Requests with an API key have no session. */
export interface Caller {
  userId: string;
  sessionId: string | null;
  /** Shown in the history of a task. */
  label: string;
}

export interface Context<Query, Body> {
  services: Services;
  request: Request;
  response: Response;
  params: Record<string, string>;
  query: Query;
  body: Body;
  caller: Caller;
}

export interface Limit {
  minutes: number;
  max: number;
  /** Count by this value of the body instead of by address, so that many addresses do not help. */
  by?: "email";
  failuresOnly?: boolean;
}

export interface Endpoint<Query extends z.ZodType = z.ZodType, Body extends z.ZodType = z.ZodType> {
  method: "get" | "post" | "patch" | "delete";
  path: string;
  tag: "Tasks" | "Projects" | "Sync" | "Sign-in" | "Account" | "Service";
  summary: string;
  description?: string;
  /** "account" needs a signed-in person. "data" also accepts an API key with the right scope. */
  access: "public" | "account" | "data";
  limits?: Limit[];
  query?: Query;
  body?: Body;
  /** The status and shape of a successful answer. */
  success: { status: number; description: string; schema?: z.ZodType };
  problems?: Record<string, string>;
  /** The return value becomes the JSON body. An endpoint that writes the answer itself returns nothing. */
  handle(context: Context<z.output<Query>, z.output<Body>>): Promise<unknown>;
}

/** Keeps the types of each endpoint while they are collected in one list. */
export const endpoint = <Query extends z.ZodType, Body extends z.ZodType>(definition: Endpoint<Query, Body>): Endpoint => definition as unknown as Endpoint;

const BEARER = /^Bearer ([\w.-]{20,1000})$/;
export const KEY_PREFIX = "nawl_";

async function identify({ sessions, database }: Services, request: Request, definition: Endpoint): Promise<Caller> {
  if (definition.access === "public") return { userId: "", sessionId: null, label: "" };
  const token = BEARER.exec(request.get("authorization") ?? "")?.[1];
  if (!token) throw new Problem(401, "sign_in_required", "Send an access token or an API key as a Bearer token.");

  if (token.startsWith(KEY_PREFIX)) {
    const key = await database.keys.findOne({ hash: sha256(token) });
    if (!key) throw new Problem(401, "invalid_token", "This API key does not exist or was removed.");
    if (definition.access !== "data") throw new Problem(403, "key_not_allowed", "API keys can use tasks and projects only.");
    if (definition.method !== "get" && key.scope === "read") throw new Problem(403, "read_only_key", "This API key can only read.");
    if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > 60_000) await database.keys.updateOne({ _id: key._id }, { $set: { lastUsedAt: new Date() } });
    return { userId: key.userId, sessionId: null, label: `API: ${key.name}` };
  }

  const identity = await sessions.verify(token);
  if (!identity) throw new Problem(401, "invalid_token", "The access token is wrong or has expired.");
  return { ...identity, label: deviceName(request.get("user-agent")) };
}

function parse(schema: z.ZodType | undefined, value: unknown, where: string): unknown {
  if (!schema) return undefined;
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const errors = result.error.issues.slice(0, 20).map((issue) => ({ field: issue.path.join(".") || where, message: issue.message }));
  throw new Problem(422, "invalid_input", `The ${where} is not valid.`, { errors });
}

function limiter({ minutes, max, by, failuresOnly }: Limit): RequestHandler {
  return rateLimit({
    windowMs: minutes * 60_000,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: failuresOnly ?? false,
    ...(by ? { keyGenerator: (request: Request) => `${by}:${sha256(String((request.body as Record<string, unknown> | undefined)?.[by]).trim().toLowerCase())}` } : {}),
    handler: (_request, _response, next) => next(new Problem(429, "too_many_requests", "Too many requests. Wait a little and try again.")),
  });
}

/** One definition mounts the route, checks who is asking, validates the input and shapes the answer. */
export function mount(router: Router, services: Services, definitions: Endpoint[]): void {
  for (const definition of definitions) {
    const limits = services.limited ? (definition.limits ?? []) : [];
    router[definition.method](definition.path, ...limits.map(limiter), async (request: Request, response: Response) => {
      const caller = await identify(services, request, definition);
      const query = parse(definition.query, request.query, "query");
      const body = parse(definition.body, request.body, "body");
      const result = await definition.handle({ services, request, response, params: request.params as Record<string, string>, query, body, caller });
      if (response.headersSent) return;
      response.status(definition.success.status);
      if (result === undefined) response.end();
      else response.json(result);
    });
  }
}
