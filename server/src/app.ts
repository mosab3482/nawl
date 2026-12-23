import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import compression from "compression";
import express, { type ErrorRequestHandler, type Express, type Request, type Response } from "express";
import helmet from "helmet";
import { z } from "zod";
import { tasksOf } from "../../shared/model.ts";
import { accountEndpoints } from "./api/account.ts";
import { authEndpoints } from "./api/auth.ts";
import { dataEndpoints } from "./api/data.ts";
import { endpoint, mount } from "./api/endpoint.ts";
import { openApi } from "./api/openapi.ts";
import { sha256 } from "./auth/crypto.ts";
import { calendarFeed } from "./calendar.ts";
import { notFound, Problem } from "./errors.ts";
import type { Services } from "./services.ts";

const WEB = fileURLToPath(new URL("../../web/dist", import.meta.url));

const serviceEndpoints = [
  endpoint({
    method: "get", path: "/meta", tag: "Service", access: "public",
    summary: "What this server can do",
    success: { status: 200, description: "The abilities", schema: z.object({ mail: z.boolean(), inboxUrl: z.string().nullable() }) },
    handle: async ({ services: { config, mailer } }) => ({ mail: mailer.delivers, inboxUrl: config.MAIL_INBOX_URL ?? null }),
  }),
];

export const endpoints = [...dataEndpoints, ...authEndpoints, ...accountEndpoints, ...serviceEndpoints];

function sendProblem(response: Response, { status, code, message, extra }: Problem): void {
  response.status(status).type("application/problem+json").send(JSON.stringify({ title: message, status, code, ...extra }));
}

const onError: ErrorRequestHandler = (error: unknown, request, response, next) => {
  if (response.headersSent) return next(error);
  if (error instanceof Problem) return sendProblem(response, error);
  const status = error instanceof Error && "status" in error && typeof error.status === "number" ? error.status : 500;
  if (status === 413) return sendProblem(response, new Problem(413, "too_large", "The request is too large."));
  if (status < 500) return sendProblem(response, new Problem(status, "bad_request", "The request could not be read. Send valid JSON."));
  console.error(`${request.method} ${request.path}:`, error);
  sendProblem(response, new Problem(500, "server_error", "Something went wrong on the server."));
};

export function createApp(services: Services): Express {
  const { config, database, log } = services;
  const secure = config.PUBLIC_URL.startsWith("https:");
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY);
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:", "blob:"],
          connectSrc: ["'self'"], fontSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
          ...(secure ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      strictTransportSecurity: secure,
      referrerPolicy: { policy: "no-referrer" },
    }),
  );
  app.use(compression({ filter: (request, response) => !String(response.getHeader("content-type")).startsWith("text/event-stream") && compression.filter(request, response) }));

  app.get("/health/live", (_request, response) => void response.json({ ok: true }));
  app.get("/health/ready", async (_request, response) => {
    await database.db.command({ ping: 1 });
    response.json({ ok: true });
  });

  app.get("/calendar/:file", async (request: Request<{ file: string }>, response) => {
    const token = /^([\w-]{43})\.ics$/.exec(request.params.file)?.[1];
    const user = token && (await database.users.findOne({ calendarHash: sha256(token) }, { projection: { _id: 1 } }));
    if (!user) throw notFound("calendar");
    const { entities } = await log.snapshot(user._id);
    response.type("text/calendar").set("Cache-Control", "private, max-age=300").send(calendarFeed(tasksOf(entities)));
  });

  const api = express.Router();
  api.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  api.use(express.json({ limit: "2mb" }));
  const document = openApi(endpoints, config.PUBLIC_URL);
  api.get("/openapi.json", (_request, response) => void response.json(document));
  mount(api, services, endpoints);
  api.use(() => {
    throw notFound("endpoint");
  });
  app.use("/api/v1", api);

  if (existsSync(WEB)) {
    // Sites that preview a link only load a picture with a complete address.
    const page = readFileSync(`${WEB}/index.html`, "utf8").replace('content="/social.png"', () => `content="${new URL("/social.png", config.PUBLIC_URL).href}"`);
    app.use("/assets", express.static(`${WEB}/assets`, { immutable: true, maxAge: "1y", fallthrough: false }));
    app.use(express.static(WEB, { index: false, setHeaders: (response) => void response.setHeader("Cache-Control", "no-cache") }));
    app.get("/{*path}", (request, response, next) => {
      if (!request.accepts("html") || /\.\w+$/.test(request.path)) return next();
      response.set("Cache-Control", "no-cache").type("html").send(page);
    });
  }
  app.use(() => {
    throw notFound("page");
  });
  app.use(onError);
  return app;
}
