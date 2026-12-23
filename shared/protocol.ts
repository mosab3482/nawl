import { mergeInto, type Entity, type Op } from "./merge.ts";

export interface Batch {
  /** Chosen by the device. Sending the same batch twice stores it once. */
  id: string;
  ops: Op[];
}

export interface SyncRequest {
  /** The last position this device has seen, or null for a device that has nothing yet. */
  cursor: number | null;
  batch?: Batch | undefined;
}

export interface SyncResponse {
  cursor: number;
  /** Everything, for a device that starts from nothing. */
  snapshot?: Entity[] | undefined;
  /** Changes made elsewhere since the cursor. */
  ops: Op[];
  /** True when there is more to fetch. */
  more: boolean;
  /** The server's clock, so a device with a wrong clock can correct itself. */
  time: number;
}

export type Transport = (request: SyncRequest) => Promise<SyncResponse>;

/** How far ahead of the server a change may claim to be. */
export const MAX_CLOCK_LEAD_MS = 2 * 60_000;
export const MAX_BATCH_OPS = 500;

/**
 * The server's log, without a database. The demonstration on the home page and the tests use it to
 * run the real protocol in one process.
 */
export class MemoryLog {
  readonly entries: Batch[] = [];
  readonly state = new Map<string, Entity>();

  sync: Transport = async ({ cursor, batch }) => {
    if (batch && !this.entries.some((entry) => entry.id === batch.id)) {
      this.entries.push(structuredClone(batch));
      mergeInto(this.state, batch.ops);
    }
    const head = this.entries.length;
    const common = { cursor: head, more: false, time: Date.now() };
    if (cursor === null) return { ...common, ops: [], snapshot: structuredClone([...this.state.values()]) };
    const ops = this.entries.slice(cursor).filter((entry) => entry.id !== batch?.id).flatMap((entry) => entry.ops);
    return { ...common, ops: structuredClone(ops) };
  };
}
