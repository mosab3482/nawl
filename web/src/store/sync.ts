import { clockTime } from "../../../shared/clock.ts";
import type { Op } from "../../../shared/merge.ts";
import { MAX_BATCH_OPS, type Transport } from "../../../shared/protocol.ts";
import type { Store } from "./store.ts";

/** "local" means there is no account, and nothing leaves this browser. */
export type SyncState = "local" | "syncing" | "synced" | "offline" | "paused" | "signed-out" | "failed";

/** The server understood the request and refused it. Trying again unchanged would not help. */
export class Refused extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;

  constructor(code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

const MAX_BATCH_BYTES = 1_000_000;
const RETRY_MS = [1_000, 3_000, 10_000, 30_000, 60_000];
const RESTING = new Set<SyncState>(["paused", "local", "signed-out"]);

/** Sends what is queued, fetches what is new, and keeps trying. One at a time, however often it is asked. */
export class SyncClient {
  state: SyncState = "local";
  #store: Store;
  #transport: Transport;
  #onArrived: (ops: Op[], confirmed: string[]) => void;
  #running: Promise<void> | null = null;
  #again = false;
  #failures = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #listeners = new Set<() => void>();

  constructor(store: Store, transport: Transport, onArrived: (ops: Op[], confirmed: string[]) => void = () => {}) {
    this.#store = store;
    this.#transport = transport;
    this.#onArrived = onArrived;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getState = (): SyncState => this.state;

  set(state: SyncState): void {
    if (state === this.state) return;
    if (RESTING.has(state)) clearTimeout(this.#timer);
    this.state = state;
    for (const listener of this.#listeners) listener();
  }

  resume(): Promise<void> {
    this.set("syncing");
    return this.sync();
  }

  /** Several changes in a row become one request. */
  soon(delay = 250): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.sync(), delay);
  }

  sync(): Promise<void> {
    if (RESTING.has(this.state)) return Promise.resolve();
    if (this.#running) {
      this.#again = true;
      return this.#running;
    }
    clearTimeout(this.#timer);
    this.#running = this.#run().finally(() => {
      this.#running = null;
      if (!this.#again) return;
      this.#again = false;
      void this.sync();
    });
    return this.#running;
  }

  #nextBatch(): { id: string; ops: Op[] } | undefined {
    const { queue, meta } = this.#store;
    if (queue.size === 0) return undefined;
    const resend = meta.inflight?.clocks.map((clock) => queue.get(clock)).filter((op) => op !== undefined);
    if (meta.inflight && resend && resend.length > 0) return { id: meta.inflight.id, ops: resend };

    const ops: Op[] = [];
    let bytes = 0;
    for (const op of queue.values()) {
      bytes += JSON.stringify(op).length * 2;
      if (ops.length > 0 && (ops.length === MAX_BATCH_OPS || bytes > MAX_BATCH_BYTES)) break;
      ops.push(op);
    }
    const id = crypto.randomUUID();
    this.#store.setMeta({ inflight: { id, clocks: ops.map((op) => op.at) } });
    return { id, ops };
  }

  async #run(): Promise<void> {
    this.set("syncing");
    try {
      for (;;) {
        const batch = this.#nextBatch();
        const confirmed = batch?.ops.map((op) => op.at) ?? [];
        const answer = await this.#transport({ cursor: this.#store.meta.cursor, batch });
        // Paused or signed out in the meantime. The batch stays in the queue and is sent again as it was.
        if (this.state !== "syncing") return;
        this.#onArrived(this.#store.receive({ ...answer, confirmed }), confirmed);
        if (!answer.more && this.#store.queue.size === 0) break;
      }
      this.#failures = 0;
      this.set("synced");
    } catch (error) {
      if (this.state !== "syncing") return;
      if (error instanceof Refused) return this.#refused(error);
      this.set("offline");
      this.soon(RETRY_MS[Math.min(this.#failures++, RETRY_MS.length - 1)]);
    }
  }

  #refused(error: Refused): void {
    if (error.code === "clock_ahead" && this.#failures++ < 3) {
      const time = Number(error.details.time);
      this.#store.clock.correct(time);
      this.#store.restamp((op) => clockTime(op.at) > time);
      this.#again = true;
      return;
    }
    this.set(error.code === "signed_out" ? "signed-out" : "failed");
  }
}
