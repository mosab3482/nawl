import { Clock } from "../../../shared/clock.ts";
import { SETTINGS_ID } from "../../../shared/fields.ts";
import { entityToOps, GONE, isGone, mergeInto, stamp, type Change, type Entity, type Fields, type Op } from "../../../shared/merge.ts";
import { projectsOf, tasksOf, toSettings, type Project, type Settings, type Task } from "../../../shared/model.ts";
import { resolveLinks, type Links } from "../../../shared/plan.ts";
import { EMPTY_META, type Account, type Meta, type Storage } from "./storage.ts";

/** Everything the screens read. A new object after every change, so React can compare it. */
export interface View {
  /** Every task that is not deleted forever, in the order the person chose. */
  tasks: Task[];
  byId: Map<string, Task>;
  projects: Project[];
  settings: Settings;
  links: Links;
}

interface Step {
  changes: Change[];
  inverse: Change[];
}

const UNDO_STEPS = 100;

/** What a field goes back to when it had no value before. The rest always have one from the start. */
const EMPTY: Fields = { projectId: null, parentId: null, due: null, time: null, estimate: null, repeat: null, doneAt: null, doneOn: null, deletedAt: null, archivedAt: null, notes: "", priority: 0, ...toSettings(undefined) };

function derive(state: Map<string, Entity>): View {
  const tasks = tasksOf(state.values());
  return { tasks, byId: new Map(tasks.map((task) => [task.id, task])), projects: projectsOf(state.values()), settings: toSettings(state.get(SETTINGS_ID)), links: resolveLinks(state.values()) };
}

/**
 * The tasks on this device. Screens read from memory and never wait for the network: a change is
 * applied, saved and queued here first, and the sync client sends it when it can.
 */
export class Store {
  readonly clock: Clock;
  readonly storage: Storage;
  readonly state = new Map<string, Entity>();
  readonly queue = new Map<string, Op>();
  meta: Meta = EMPTY_META;
  /** False when the browser refuses to keep data, as some private windows do. */
  durable = true;
  view: View = derive(new Map());

  #listeners = new Set<() => void>();
  #onLocal = new Set<(ops: Op[]) => void>();
  #undo: Step[] = [];
  #redo: Step[] = [];

  constructor(storage: Storage, clock = new Clock()) {
    this.storage = storage;
    this.clock = clock;
  }

  async load(): Promise<this> {
    try {
      const { entities, queue, meta } = await this.storage.load();
      for (const entity of entities) {
        this.state.set(entity.id, entity);
        for (const at of Object.values(entity.clocks)) this.clock.observe(at);
      }
      for (const op of queue) this.queue.set(op.at, op);
      this.meta = meta;
    } catch {
      this.durable = false;
    }
    this.#changed();
    return this;
  }

  /** Another tab may have written since we loaded. Used when this tab takes over the syncing. */
  async reloadQueue(): Promise<void> {
    const saved = await this.storage.load().catch(() => null);
    if (!saved) return;
    this.queue.clear();
    for (const op of saved.queue) this.queue.set(op.at, op);
    this.meta = saved.meta;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getView = (): View => this.view;

  /** Hear about changes made here, as opposed to changes that arrived. */
  onLocal(listener: (ops: Op[]) => void): () => void {
    this.#onLocal.add(listener);
    return () => this.#onLocal.delete(listener);
  }

  /**
   * Applies one action of the person, made of any number of changes. It is undone as one. The
   * answer takes back exactly this action, for an "Undo" button that is pressed after other changes.
   */
  run(...all: Change[]): () => void {
    const changes = all.filter((change) => Object.keys(change.set).length > 0);
    if (changes.length === 0) return () => {};
    let step: Step | undefined;
    // Deleting forever is the one thing that cannot be taken back.
    if (!changes.some((change) => change.set[GONE])) {
      const inverse = changes.flatMap((change) => this.#inverse(change)).reverse();
      const again: Change[] = changes.map((change) => (this.state.has(change.id) ? change : { ...change, set: { ...change.set, ...(change.kind === "settings" ? {} : { deletedAt: null }) }, derived: false }));
      if (inverse.length > 0) {
        step = { changes: again, inverse };
        this.#undo = [...this.#undo.slice(1 - UNDO_STEPS), step];
        this.#redo = [];
      }
    }
    this.#commit(changes);
    return () => step && this.#takeBack(step);
  }

  #takeBack(step: Step): void {
    if (this.#undo.at(-1) === step) return void this.undo();
    const index = this.#undo.indexOf(step);
    if (index < 0) return;
    const later = this.#undo.slice(index + 1).flatMap((other) => other.inverse);
    this.#undo = this.#undo.toSpliced(index, 1);
    const changes = step.inverse.map((change) => {
      const set: Fields = {};
      for (const [field, value] of Object.entries(change.set)) {
        // Changed again since then: the newer value stays, and undoing that change now skips over this one.
        const newer = later.find((other) => other.id === change.id && field in other.set);
        if (newer) newer.set[field] = value;
        else set[field] = value;
      }
      return { ...change, set };
    });
    this.#commit(changes.filter((change) => Object.keys(change.set).length > 0));
  }

  undo(): boolean {
    const step = this.#undo.pop();
    if (!step) return false;
    this.#redo.push(step);
    this.#commit(step.inverse);
    return true;
  }

  redo(): boolean {
    const step = this.#redo.pop();
    if (!step) return false;
    this.#undo.push(step);
    this.#commit(step.changes);
    return true;
  }

  #inverse({ kind, id, set }: Change): Change[] {
    const before = this.state.get(id);
    if (isGone(before)) return [];
    // What did not exist before goes to the trash. Everything else gets its old values back.
    if (!before && kind !== "settings") return [{ kind, id, set: { deletedAt: new Date().toISOString() } }];
    const old: Fields = {};
    for (const field of Object.keys(set)) {
      const value = before?.fields[field] ?? (field.startsWith("tag:") || field.startsWith("after:") ? false : EMPTY[field]);
      if (value !== undefined && field !== "timeZone") old[field] = value;
    }
    return Object.keys(old).length > 0 ? [{ kind, id, set: old }] : [];
  }

  #commit(changes: Change[]): void {
    if (changes.length === 0) return;
    const ops = changes.map((change) => stamp(change, this.clock));
    const touched = mergeInto(this.state, ops);
    for (const op of ops) this.queue.set(op.at, op);
    this.#save({ touched, enqueue: ops });
    this.#changed();
    for (const listener of this.#onLocal) listener(ops);
  }

  /** Changes from another tab. That tab has already saved them. */
  adopt(ops: Op[], queued: boolean): void {
    for (const op of ops) {
      this.clock.observe(op.at);
      if (queued) this.queue.set(op.at, op);
    }
    if (mergeInto(this.state, ops).size > 0) this.#changed();
  }

  /** Changes from the server, and the proof that ours arrived. Returns everything that came in. */
  receive({ snapshot = [], ops, cursor, confirmed = [] }: { snapshot?: Entity[] | undefined; ops: Op[]; cursor: number; confirmed?: string[] }): Op[] {
    const incoming = [...snapshot.flatMap((entity) => entityToOps(entity, this.clock.origin())), ...ops];
    for (const op of incoming) this.clock.observe(op.at);
    const touched = mergeInto(this.state, incoming);
    for (const clock of confirmed) this.queue.delete(clock);
    this.meta = { ...this.meta, cursor, inflight: null };
    this.#save({ touched, dequeue: confirmed, meta: { cursor, inflight: null } });
    if (touched.size > 0) this.#changed();
    return incoming;
  }

  setMeta(meta: Partial<Meta>): void {
    this.meta = { ...this.meta, ...meta };
    this.#save({ touched: new Set(), meta });
  }

  /** Links the tasks on this device to an account and queues all of them, so the first sync uploads them. */
  join(account: Account): void {
    this.queue.clear();
    for (const entity of this.state.values()) {
      for (const op of entityToOps(entity, this.clock.origin())) this.queue.set(op.at, op);
    }
    this.meta = { cursor: null, account, inflight: null };
    this.#save({ touched: new Set(), enqueue: [...this.queue.values()], meta: this.meta });
  }

  /** Gives queued changes a new time, after the server said that this device's clock is wrong. */
  restamp(isWrong: (op: Op) => boolean): void {
    const wrong = [...this.queue.values()].filter(isWrong);
    for (const op of wrong) {
      const at = this.clock.tick();
      this.queue.delete(op.at);
      this.queue.set(at, { ...op, at });
      const entity = this.state.get(op.id);
      if (!entity || isGone(entity)) continue;
      const clocks = { ...entity.clocks };
      for (const field of Object.keys(op.set)) if (clocks[field] === op.at) clocks[field] = at;
      this.state.set(op.id, { ...entity, clocks });
    }
    this.meta = { ...this.meta, inflight: null };
    this.#save({ touched: new Set(wrong.map((op) => op.id)), dequeue: wrong.map((op) => op.at), enqueue: [...this.queue.values()], meta: { inflight: null } });
    this.#changed();
  }

  async clear(): Promise<void> {
    this.state.clear();
    this.queue.clear();
    this.#undo = [];
    this.#redo = [];
    this.meta = EMPTY_META;
    await this.storage.clear().catch(() => {});
    this.#changed();
  }

  #save({ touched, ...write }: { touched: Set<string>; enqueue?: Op[]; dequeue?: string[]; meta?: Partial<Meta> }): void {
    this.storage.write({ ...write, entities: [...touched].map((id) => this.state.get(id)!) }).catch(() => {
      if (!this.durable) return;
      this.durable = false;
      this.#changed();
    });
  }

  #changed(): void {
    this.view = derive(this.state);
    for (const listener of this.#listeners) listener();
  }
}
