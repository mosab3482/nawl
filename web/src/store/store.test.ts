import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createTask, momentOf } from "../../../shared/actions.ts";
import { Clock } from "../../../shared/clock.ts";
import type { Change } from "../../../shared/merge.ts";
import { MAX_CLOCK_LEAD_MS, MemoryLog, type Transport } from "../../../shared/protocol.ts";
import { MemoryStorage } from "./storage.ts";
import { Store } from "./store.ts";
import { Refused, SyncClient } from "./sync.ts";

const add = (id: string, title = id): Change => createTask(id, { title, order: "V1" }, momentOf());
const set = (id: string, fields: Change["set"]): Change => ({ kind: "task", id, set: fields });
const open = (store: Store) => store.view.tasks.filter((task) => !task.deletedAt).map((task) => task.title);

function device(transport: Transport, clock?: Clock) {
  const store = new Store(new MemoryStorage(), clock);
  const sync = new SyncClient(store, transport);
  sync.state = "offline";
  return { store, sync };
}

describe("undo", () => {
  test("goes back and forth through edits, new tasks and tags", () => {
    const store = new Store(new MemoryStorage());
    store.run(add("task-0001", "First"));
    store.run(set("task-0001", { title: "Renamed", "tag:home": true, due: "2026-05-20" }));
    store.undo();
    assert.partialDeepStrictEqual(store.view.byId.get("task-0001"), { title: "First", tags: [], due: null });
    store.redo();
    assert.partialDeepStrictEqual(store.view.byId.get("task-0001"), { title: "Renamed", tags: ["home"], due: "2026-05-20" });
    store.undo();
    store.undo();
    assert.deepEqual(open(store), []);
    store.redo();
    assert.deepEqual(open(store), ["First"]);
    assert.equal(store.undo() && store.undo(), false);
  });

  test("one action can be taken back after others, and later edits stay", () => {
    const store = new Store(new MemoryStorage());
    store.run(add("task-0001"), add("task-0002"));
    const takeBack = store.run(set("task-0001", { due: "2026-05-20", priority: 2 }), set("task-0002", { deletedAt: "2026-05-20T10:00:00.000Z" }));
    store.run(set("task-0001", { due: "2026-05-22" }));
    takeBack();
    assert.partialDeepStrictEqual(store.view.byId.get("task-0001"), { due: "2026-05-22", priority: 0 });
    assert.equal(store.view.byId.get("task-0002")?.deletedAt, null);
    takeBack();
    store.undo();
    assert.equal(store.view.byId.get("task-0001")?.due, null);
  });

  test("deleting forever cannot be undone", () => {
    const store = new Store(new MemoryStorage());
    store.run(add("task-0001"));
    store.run(set("task-0001", { gone: true }));
    store.undo();
    assert.deepEqual(store.view.tasks, []);
  });
});

describe("syncing", () => {
  test("an answer that got lost does not repeat or lose anything", async () => {
    const log = new MemoryLog();
    let lose = true;
    const { store, sync } = device(async (request) => {
      const answer = await log.sync(request);
      if (lose) throw new TypeError("network");
      return answer;
    });
    store.run(add("task-0001"));
    await sync.sync();
    assert.equal(sync.state, "offline");
    store.run(add("task-0002"));
    lose = false;
    await sync.sync();
    assert.equal(sync.state, "synced");
    assert.deepEqual(log.entries.map((entry) => entry.ops.length), [1, 1]);
    assert.equal(store.queue.size, 0);
  });

  test("work done before there was an account is uploaded with it", async () => {
    const log = new MemoryLog();
    const old = device(log.sync);
    old.store.run(add("task-0001", "From the phone"));
    await old.sync.sync();

    const { store, sync } = device(log.sync);
    store.run(add("task-0002", "From this browser"), add("task-0003", "Deleted here"));
    store.run(set("task-0003", { gone: true }));
    store.join({ id: "me", email: "me@example.com" });
    await sync.sync();
    await old.sync.sync();
    assert.deepEqual(open(store).sort(), ["From the phone", "From this browser"]);
    assert.deepEqual(old.store.state, new Map([...old.store.state.keys()].map((id) => [id, store.state.get(id)!])));
  });

  test("a device whose clock is an hour ahead corrects itself and syncs", async () => {
    const log = new MemoryLog();
    const { store, sync } = device(
      async (request) => {
        const time = Date.now();
        if (request.batch?.ops.some((op) => Number.parseInt(op.at.slice(0, 9), 36) > time + MAX_CLOCK_LEAD_MS)) throw new Refused("clock_ahead", "", { time });
        return log.sync(request);
      },
      new Clock(undefined, () => Date.now() + 3_600_000),
    );
    store.run(add("task-0001", "Early"));
    await sync.sync();
    await sync.sync();
    assert.equal(sync.state, "synced");
    const normal = device(log.sync);
    await normal.sync.sync();
    normal.store.run(set("task-0001", { title: "Later edit" }));
    await normal.sync.sync();
    await sync.sync();
    assert.deepEqual(open(store), ["Later edit"]);
  });

  test("a large upload is split", async () => {
    const log = new MemoryLog();
    const { store, sync } = device(log.sync);
    store.run(...Array.from({ length: 1_200 }, (_, index) => add(`task-${index}-x`)));
    await sync.sync();
    assert.deepEqual(log.entries.map((entry) => entry.ops.length), [500, 500, 200]);
  });
});
