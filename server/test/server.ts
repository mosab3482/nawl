import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { SyncResponse } from "../../shared/protocol.ts";
import { createApp } from "../src/app.ts";
import { readConfig } from "../src/config.ts";
import type { Mail } from "../src/mail/mailer.ts";
import { createServices, type Services } from "../src/services.ts";

export const PASSWORD = "correct horse battery";

export interface Answer<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

export interface TestServer {
  url: string;
  services: Services;
  mails: Mail[];
  call<T = any>(method: string, path: string, options?: { body?: unknown; token?: string; cookie?: string; headers?: Record<string, string> }): Promise<Answer<T>>;
  /** Waits for the next code sent to this address. */
  code(email: string): Promise<string>;
  signUp(email?: string): Promise<Account>;
  /** Stops it and removes its database. */
  close(): Promise<void>;
}

export interface Account {
  email: string;
  id: string;
  token: string;
  cookie: string;
}

export const cookieOf = ({ headers }: Answer): string => headers.getSetCookie()[0]?.split(";")[0] ?? "";

/** A complete server with a database of its own. Mail stays in a list. */
export async function openServer(options: { limited?: boolean; port?: number } = {}): Promise<TestServer> {
  const base = process.env.TEST_MONGO_URL ?? "mongodb://127.0.0.1:27217";
  const mails: Mail[] = [];
  const config = readConfig({ NODE_ENV: "test", PASSWORD_COST: "10", MONGO_URL: `${base}/nawl-test-${randomUUID().slice(0, 8)}`, PUBLIC_URL: options.port ? `http://127.0.0.1:${options.port}` : "http://nawl.test" });
  const services = await createServices(config, { mailer: { delivers: true, send: async (mail) => void mails.push(mail) }, limited: options.limited ?? false });
  const server = createApp(services).listen(options.port ?? 0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const close = async () => {
    services.hub.close();
    server.close();
    server.closeAllConnections();
    await services.database.db.dropDatabase();
    await services.close();
  };

  const call: TestServer["call"] = async (method, path, { body, token, cookie, headers = {} } = {}) => {
    const response = await fetch(url + (path.startsWith("/calendar/") || path.startsWith("/health") ? path : `/api/v1${path}`), {
      method,
      headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}), ...(cookie ? { cookie } : {}), ...headers },
      ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
    });
    const text = await response.text();
    const isJson = response.headers.get("content-type")?.includes("json");
    return { status: response.status, body: isJson && text ? JSON.parse(text) : text, headers: response.headers };
  };

  const code: TestServer["code"] = async (email) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const index = mails.findIndex((mail) => mail.to === email && /\b\d{6}\b/.test(mail.text));
      if (index >= 0) return /\b\d{6}\b/.exec(mails.splice(index, 1)[0]!.text)![0];
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`No code was sent to ${email}`);
  };

  const signUp: TestServer["signUp"] = async (email = `${randomUUID().slice(0, 8)}@example.com`) => {
    const { body } = await call("POST", "/auth/register", { body: { email, password: PASSWORD } });
    const answer = await call("POST", "/auth/register/confirm", { body: { ticket: body.ticket, code: await code(email) } });
    if (answer.status !== 201) throw new Error(JSON.stringify(answer.body));
    return { email, id: answer.body.account.id, token: answer.body.accessToken, cookie: cookieOf(answer) };
  };

  return { url, services, mails, call, code, signUp, close };
}

export type Sync = Answer<SyncResponse>;
