import type { SyncRequest, SyncResponse } from "../../../shared/protocol.ts";
import type { Account } from "./storage.ts";
import { Refused } from "./sync.ts";

interface SignedIn {
  accessToken: string;
  expiresIn: number;
  account: Account;
}

async function send<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (response.ok) return data as T;
  // The server being down or busy is like being offline: worth another try later.
  if (response.status >= 500 && response.status !== 503) throw new TypeError(`The server answered ${response.status}`);
  throw new Refused(String(data.code ?? "failed"), String(data.title ?? ""), data);
}

/** Runs one at a time across all tabs. Without the Web Locks API, tabs do not wait for each other. */
export const alone = <T>(name: string, action: () => Promise<T>): Promise<T> => ("locks" in navigator ? navigator.locks.request(name, action) : action()) as Promise<T>;

const LEAVING = "nawl:leaving";

/** Talks to the server. The access token stays in memory; the browser keeps the refresh token in a cookie we cannot read. */
export class Client {
  #token: { value: string; expires: number } | null = null;
  #refreshing: Promise<string> | null = null;

  #accept({ accessToken, expiresIn, account }: SignedIn): Account {
    localStorage.removeItem(LEAVING);
    this.#token = { value: accessToken, expires: Date.now() + (expiresIn - 20) * 1000 };
    return account;
  }

  /** Two tabs refreshing at once would look like a copied token, so they take turns. */
  #refresh(): Promise<string> {
    this.#refreshing ??= alone("nawl-refresh", () => send<SignedIn>("POST", "/auth/refresh"))
      .then((answer) => (this.#accept(answer), answer.accessToken))
      .finally(() => (this.#refreshing = null));
    return this.#refreshing;
  }

  async #validToken(): Promise<string> {
    return this.#token && this.#token.expires > Date.now() ? this.#token.value : this.#refresh();
  }

  async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    try {
      return await send<T>(method, path, body, await this.#validToken());
    } catch (error) {
      if (!(error instanceof Refused) || error.code !== "invalid_token") throw error;
      return send<T>(method, path, body, await this.#refresh());
    }
  }

  sync = (request: SyncRequest): Promise<SyncResponse> => this.call("POST", "/sync", request);

  meta = () => send<{ mail: boolean; inboxUrl: string | null }>("GET", "/meta");
  register = (email: string, password: string, language: string) => send<{ ticket: string }>("POST", "/auth/register", { email, password, language });
  confirmRegistration = async (ticket: string, code: string) => this.#accept(await send("POST", "/auth/register/confirm", { ticket, code }));
  signIn = async (email: string, password: string) => this.#accept(await send("POST", "/auth/login", { email, password }));
  askReset = (email: string, language: string) => send<{ ticket: string }>("POST", "/auth/reset", { email, language });
  confirmReset = async (ticket: string, code: string, password: string) => this.#accept(await send("POST", "/auth/reset/confirm", { ticket, code, password }));

  async signOut(): Promise<void> {
    this.#token = null;
    localStorage.setItem(LEAVING, "1");
    await this.finishSignOut();
  }

  /** Someone who signed out without a connection is signed out on the server when there is one again. */
  async finishSignOut(): Promise<void> {
    if (!localStorage.getItem(LEAVING)) return;
    await send("POST", "/auth/logout");
    localStorage.removeItem(LEAVING);
  }

  /** Listens until the connection ends. Returns the reason, so the caller can decide to come back. */
  async listen(onChanged: () => void, signal: AbortSignal): Promise<"signed-out" | "closed"> {
    const response = await fetch("/api/v1/sync/live", { headers: { Authorization: `Bearer ${await this.#validToken()}` }, signal });
    if (!response.ok || !response.body) return "closed";
    let buffer = "";
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";
      if (events.some((event) => event.startsWith("event: signed-out"))) return "signed-out";
      if (events.some((event) => event.startsWith("event: changed"))) onChanged();
    }
    return "closed";
  }
}
