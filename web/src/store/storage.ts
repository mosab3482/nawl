import type { Entity, Op } from "../../../shared/merge.ts";

export interface Account {
  id: string;
  email: string;
}

export interface Meta {
  /** The last position of the server's log that this browser has seen. */
  cursor: number | null;
  /** Who the tasks here belong to. Null while there is no account. */
  account: Account | null;
  /** A batch that was sent but not confirmed. It has to be sent again exactly as it was. */
  inflight: { id: string; clocks: string[] } | null;
}

export interface Saved {
  entities: Entity[];
  /** Changes the server has not confirmed yet. Each is identified by its clock. */
  queue: Op[];
  meta: Meta;
}

export interface Write {
  entities?: Entity[];
  enqueue?: Op[];
  /** Clocks of confirmed changes. */
  dequeue?: string[];
  meta?: Partial<Meta>;
}

export interface Storage {
  load(): Promise<Saved>;
  write(change: Write): Promise<void>;
  clear(): Promise<void>;
}

export const EMPTY_META: Meta = { cursor: null, account: null, inflight: null };

export class MemoryStorage implements Storage {
  load = async (): Promise<Saved> => ({ entities: [], queue: [], meta: EMPTY_META });
  write = async (): Promise<void> => {};
  clear = async (): Promise<void> => {};
}

const STORES = ["entities", "queue", "meta"];

const settled = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Everything in one transaction: a task and the note that it still has to be sent are saved together or not at all. */
export class BrowserStorage implements Storage {
  #open: Promise<IDBDatabase>;

  constructor(name = "nawl") {
    // Some browsers throw right here when they do not allow storage, so it has to happen inside the promise.
    this.#open = Promise.resolve().then(() => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("entities", { keyPath: "id" });
        request.result.createObjectStore("queue", { keyPath: "at" });
        request.result.createObjectStore("meta");
      };
      return result(request);
    });
  }

  async load(): Promise<Saved> {
    const transaction = (await this.#open).transaction(STORES);
    const meta = transaction.objectStore("meta");
    const [entities, queue, cursor, account, inflight] = await Promise.all([
      result<Entity[]>(transaction.objectStore("entities").getAll()),
      result<Op[]>(transaction.objectStore("queue").getAll()),
      result<Meta["cursor"] | undefined>(meta.get("cursor")),
      result<Meta["account"] | undefined>(meta.get("account")),
      result<Meta["inflight"] | undefined>(meta.get("inflight")),
    ]);
    return { entities, queue, meta: { cursor: cursor ?? null, account: account ?? null, inflight: inflight ?? null } };
  }

  async write({ entities = [], enqueue = [], dequeue = [], meta = {} }: Write): Promise<void> {
    const transaction = (await this.#open).transaction(STORES, "readwrite");
    for (const entity of entities) transaction.objectStore("entities").put(entity);
    for (const clock of dequeue) transaction.objectStore("queue").delete(clock);
    for (const op of enqueue) transaction.objectStore("queue").put(op);
    for (const [key, value] of Object.entries(meta)) transaction.objectStore("meta").put(value, key);
    await settled(transaction);
  }

  async clear(): Promise<void> {
    const transaction = (await this.#open).transaction(STORES, "readwrite");
    for (const name of STORES) transaction.objectStore(name).clear();
    await settled(transaction);
  }
}
