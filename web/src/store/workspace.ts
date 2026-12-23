import type { Op } from "../../../shared/merge.ts";
import { Client } from "./client.ts";
import { BrowserStorage, type Account } from "./storage.ts";
import { Store } from "./store.ts";
import { SyncClient, type SyncState } from "./sync.ts";

type Message =
  | { type: "local"; ops: Op[] }
  | { type: "arrived"; ops: Op[]; confirmed: string[]; cursor: number }
  | { type: "state"; state: SyncState }
  | { type: "wish"; wish: "pause" | "resume" | "sync" }
  | { type: "reload" };

/**
 * The tasks in this browser, shared by all its tabs. Every tab changes and saves tasks itself. One
 * tab at a time holds a lock and talks to the server for all of them; when it closes, another takes over.
 */
export class Workspace {
  readonly store = new Store(new BrowserStorage());
  readonly client = new Client();
  readonly sync: SyncClient;
  /** Settled when the tasks of this browser are here. Pages without tasks do not wait for it. */
  readonly ready: Promise<unknown>;
  #tabs = new BroadcastChannel("nawl");
  #leading = false;
  #live = new AbortController();

  constructor() {
    this.sync = new SyncClient(this.store, this.client.sync, (ops, confirmed) => this.#tell({ type: "arrived", ops, confirmed, cursor: this.store.meta.cursor ?? 0 }));
    this.store.onLocal((ops) => {
      this.#tell({ type: "local", ops });
      if (this.#leading) this.sync.soon();
    });
    this.sync.subscribe(() => {
      if (this.#leading) this.#tell({ type: "state", state: this.sync.state });
    });
    this.#tabs.onmessage = ({ data }: MessageEvent<Message>) => this.#hear(data);
    this.ready = this.store.load();
  }

  #tell(message: Message): void {
    this.#tabs.postMessage(message);
  }

  #hear(message: Message): void {
    if (message.type === "local") {
      this.store.adopt(message.ops, true);
      if (this.#leading) this.sync.soon();
    } else if (message.type === "arrived") {
      for (const clock of message.confirmed) this.store.queue.delete(clock);
      this.store.meta = { ...this.store.meta, cursor: message.cursor };
      this.store.adopt(message.ops, false);
    } else if (message.type === "state") {
      if (!this.#leading) this.sync.set(message.state);
    } else if (message.type === "wish") {
      if (this.#leading) this.#obey(message.wish);
    } else {
      location.reload();
    }
  }

  async start(): Promise<void> {
    await this.ready;
    if (this.store.meta.account) this.sync.set("offline");
    const lead = async () => {
      await this.store.reloadQueue();
      this.#leading = true;
      this.#connect();
      // Holds the lock until the tab closes.
      return new Promise<never>(() => {});
    };
    if ("locks" in navigator) void navigator.locks.request("nawl-sync", lead);
    else void lead();
    // A tab that is not in charge learns the current state by asking for a sync.
    setTimeout(() => this.#leading || this.ask("sync"), 500);
    const finishSignOut = () => void this.client.finishSignOut().catch(() => {});
    finishSignOut();
    window.addEventListener("online", finishSignOut);
    window.addEventListener("online", () => this.#obey("sync"));
    window.addEventListener("offline", () => this.#leading && this.sync.state === "synced" && this.sync.set("offline"));
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && this.#obey("sync"));
  }

  /** Sends the wish to whichever tab is in charge, which may be this one. */
  ask(wish: "pause" | "resume" | "sync"): void {
    if (this.#leading) this.#obey(wish);
    else this.#tell({ type: "wish", wish });
  }

  #obey(wish: "pause" | "resume" | "sync"): void {
    if (!this.#leading || !this.store.meta.account) return;
    if (wish === "pause") {
      this.#live.abort();
      this.sync.set("paused");
    } else if (wish === "resume") {
      this.#connect();
    } else void this.sync.sync();
  }

  #connect(): void {
    if (!this.store.meta.account) return;
    this.#live.abort();
    this.#live = new AbortController();
    void this.sync.resume();
    void this.#listen(this.#live.signal);
  }

  async #listen(signal: AbortSignal): Promise<void> {
    for (let wait = 1_000; !signal.aborted; wait = Math.min(wait * 2, 60_000)) {
      const started = Date.now();
      const reason = await this.client.listen(() => void this.sync.sync(), signal).catch(() => "closed" as const);
      if (signal.aborted) return;
      if (reason === "signed-out" || this.sync.state === "signed-out") return this.sync.set("signed-out");
      if (Date.now() - started > 60_000) wait = 1_000;
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (!signal.aborted) void this.sync.sync();
    }
  }

  /** After signing in. Tasks that were made here without an account move into it. */
  async enter(account: Account): Promise<void> {
    const previous = this.store.meta.account;
    if (previous && previous.id !== account.id) await this.store.clear();
    if (previous?.id === account.id) this.store.setMeta({ account });
    else this.store.join(account);
    this.#tell({ type: "reload" });
    this.#leading = true;
    this.#connect();
  }

  /** Signs out and removes the tasks from this browser. They stay in the account. */
  async leave(): Promise<void> {
    this.#live.abort();
    this.sync.set("local");
    // The tasks go first and do not wait for the server: the person may close the page right away.
    void this.client.signOut().catch(() => {});
    await this.store.clear();
    this.#tell({ type: "reload" });
  }
}
