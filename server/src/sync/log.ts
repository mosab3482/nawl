import { randomUUID } from "node:crypto";
import { Clock, clockTime } from "../../../shared/clock.ts";
import { GONE, isGone, merge, stamp, type Change, type Entity, type Op } from "../../../shared/merge.ts";
import { MAX_CLOCK_LEAD_MS, type Batch, type SyncRequest, type SyncResponse } from "../../../shared/protocol.ts";
import { isDuplicate, type Database, type LogEntry, type StoredEntity } from "../db.ts";
import { Problem } from "../errors.ts";
import type { Hub } from "./hub.ts";

const PAGE = 200;
const MAX_ENTITIES = 20_000;

const plain = ({ id, kind, fields, clocks }: StoredEntity): Entity => ({ id, kind, fields, clocks });

/**
 * Everything that changes goes into a numbered log first. The current state is worked out from it
 * with the same merge function the browser uses.
 *
 * Positions have no gaps. A writer takes the position after the last one it can see, and a unique
 * index lets only one writer have it; the others look again. A reader at position 7 can therefore
 * never miss a slow writer that later appears at 6.
 */
export class Log {
  #database: Database;
  #hub: Hub;
  #clock = new Clock();

  constructor(database: Database, hub: Hub) {
    this.#database = database;
    this.#hub = hub;
  }

  async #head(workspace: string): Promise<number> {
    const last = await this.#database.log.find({ workspace }, { projection: { seq: 1 } }).sort({ seq: -1 }).limit(1).next();
    return last?.seq ?? 0;
  }

  async append(workspace: string, batch: Batch, by: string): Promise<void> {
    if (batch.ops.length === 0) return;
    if (batch.ops.some((op) => op.set.createdAt !== undefined) && (await this.#database.entities.countDocuments({ workspace }, { limit: MAX_ENTITIES })) >= MAX_ENTITIES) {
      throw new Problem(409, "workspace_full", `A workspace holds up to ${MAX_ENTITIES} tasks and projects.`);
    }
    for (;;) {
      const seq = (await this.#head(workspace)) + 1;
      try {
        await this.#database.log.insertOne({ workspace, seq, batch: batch.id, by, at: new Date(), ops: batch.ops });
        break;
      } catch (error) {
        if (!isDuplicate(error)) throw error;
        if (await this.#database.log.findOne({ workspace, batch: batch.id }, { projection: { _id: 1 } })) return;
      }
    }
    this.#hub.announce(workspace, await this.catchUp(workspace));
  }

  /**
   * Brings the stored state up to the end of the log. If the server stopped between writing the log
   * and the state, the next request finishes the work. Running it twice at once is harmless, because
   * merging a change twice does nothing.
   */
  async catchUp(workspace: string): Promise<number> {
    const { log, workspaces } = this.#database;
    const [state, head] = await Promise.all([workspaces.findOne({ _id: workspace }), this.#head(workspace)]);
    let applied = state?.applied ?? 0;
    while (applied < head) {
      const entries = await log.find({ workspace, seq: { $gt: applied } }).sort({ seq: 1 }).limit(PAGE).toArray();
      if (entries.length === 0) break;
      const byEntity = Map.groupBy(entries.flatMap((entry) => entry.ops), (op) => op.id);
      await Promise.all([...byEntity].map(([id, ops]) => this.#apply(workspace, id, ops)));
      applied = entries.at(-1)!.seq;
      await workspaces.updateOne({ _id: workspace }, { $max: { applied } }, { upsert: true });
    }
    return applied;
  }

  async #apply(workspace: string, id: string, ops: Op[]): Promise<void> {
    const { entities, log } = this.#database;
    for (;;) {
      const stored = await entities.findOne({ workspace, id });
      const before = stored ? plain(stored) : undefined;
      const after = ops.reduce<Entity | undefined>(merge, before);
      if (!after || after === before) break;
      const next: StoredEntity = { ...after, workspace, rev: (stored?.rev ?? 0) + 1 };
      try {
        if (!stored) {
          await entities.insertOne(next);
          break;
        }
        if ((await entities.replaceOne({ workspace, id, rev: stored.rev }, next)).matchedCount === 1) break;
      } catch (error) {
        if (!isDuplicate(error)) throw error;
      }
    }
    // Deleted forever means deleted from the history too.
    if (ops.some((op) => op.set[GONE] === true)) {
      const everythingElse = { id, [`set.${GONE}`]: { $ne: true } } as Partial<Op>;
      await log.updateMany({ workspace, "ops.id": id }, { $pull: { ops: everythingElse } });
    }
  }

  async snapshot(workspace: string): Promise<{ cursor: number; entities: Entity[] }> {
    // Read the position first. Changes that arrive in between are sent again later, which is harmless.
    const cursor = await this.catchUp(workspace);
    return { cursor, entities: (await this.#database.entities.find({ workspace }).toArray()).map(plain) };
  }

  async sync(workspace: string, { cursor, batch }: SyncRequest, by: string): Promise<SyncResponse> {
    const time = Date.now();
    const ahead = batch?.ops.some((op) => clockTime(op.at) > time + MAX_CLOCK_LEAD_MS);
    if (ahead) throw new Problem(409, "clock_ahead", "The clock of this device is ahead of the server.", { time });
    if (batch) await this.append(workspace, batch, by);

    if (cursor === null) {
      const { cursor: head, entities } = await this.snapshot(workspace);
      return { cursor: head, snapshot: entities, ops: [], more: false, time };
    }
    const entries = await this.#database.log.find({ workspace, seq: { $gt: cursor } }).sort({ seq: 1 }).limit(PAGE + 1).toArray();
    const page = entries.slice(0, PAGE);
    return {
      cursor: page.at(-1)?.seq ?? cursor,
      ops: page.filter((entry) => entry.batch !== batch?.id).flatMap((entry) => entry.ops),
      more: entries.length > PAGE,
      time,
    };
  }

  async find(workspace: string, ids: string[]): Promise<Entity[]> {
    await this.catchUp(workspace);
    return (await this.#database.entities.find({ workspace, id: { $in: ids } }).toArray()).map(plain).filter((entity) => !isGone(entity));
  }

  /** Changes made through the REST API. They take the same road as changes from a device. */
  async commit(workspace: string, changes: Change[], by: string): Promise<void> {
    // A device whose clock runs a little fast may have stamped these tasks later than our own time.
    for (const entity of await this.find(workspace, changes.map((change) => change.id))) Object.values(entity.clocks).forEach((at) => this.#clock.observe(at));
    await this.append(workspace, { id: randomUUID(), ops: changes.map((change) => stamp(change, this.#clock)) }, by);
  }

  async history(workspace: string, id: string, limit = 100): Promise<(Pick<LogEntry, "at" | "by"> & { set: Op["set"] })[]> {
    const entries = await this.#database.log.find({ workspace, "ops.id": id }).sort({ seq: -1 }).limit(limit).toArray();
    return entries.flatMap(({ at, by, ops }) => ops.filter((op) => op.id === id).toReversed().map((op) => ({ at, by, set: op.set })));
  }
}
