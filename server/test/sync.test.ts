import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, test } from "node:test";
import { createTask, momentOf } from "../../shared/actions.ts";
import { Clock } from "../../shared/clock.ts";
import { mergeInto, stamp, type Change, type Entity, type Op } from "../../shared/merge.ts";
import type { SyncResponse } from "../../shared/protocol.ts";
import { PASSWORD, startServer, type Account } from "./helpers.ts";

const { call, signUp, services, url } = await startServer();

/** The smallest device that follows the protocol. */
class Device {
  clock = new Clock();
  state = new Map<string, Entity>();
  cursor: number | null = null;
  pending: Op[] = [];
  account: Account;

  constructor(account: Account) {
    this.account = account;
  }

  change(...changes: Change[]): this {
    const ops = changes.map((change) => stamp(change, this.clock));
    mergeInto(this.state, ops);
    this.pending.push(...ops);
    return this;
  }

  async sync(batchId: string = randomUUID()): Promise<SyncResponse> {
    const { status, body } = await call<SyncResponse>("POST", "/sync", { token: this.account.token, body: { cursor: this.cursor, ...(this.pending.length > 0 ? { batch: { id: batchId, ops: this.pending } } : {}) } });
    assert.equal(status, 200, JSON.stringify(body));
    this.pending = [];
    this.cursor = body.cursor;
    for (const entity of body.snapshot ?? []) this.state.set(entity.id, entity);
    mergeInto(this.state, body.ops);
    if (body.more) await this.sync();
    return body;
  }

  get picture() {
    return Object.fromEntries([...this.state].sort());
  }
}

const task = (title: string, id = randomUUID()) => createTask(id, { title, order: "V1" }, momentOf());
const set = (id: string, fields: Change["set"]): Change => ({ kind: "task", id, set: fields });

describe("sync", { concurrency: true }, () => {
  test("two devices that worked apart end up the same", async () => {
    const account = await signUp();
    const [phone, laptop] = [new Device(account), new Device(account)];
    const shared = task("Plan the trip");
    phone.change(shared);
    await phone.sync();
    await laptop.sync();

    phone.change(set(shared.id, { due: "2026-06-01" }), task("Buy tickets"));
    laptop.change(set(shared.id, { title: "Plan the summer trip" }), task("Book a room"));
    await phone.sync();
    await laptop.sync();
    await phone.sync();

    assert.deepEqual(phone.picture, laptop.picture);
    assert.equal(phone.state.size, 3);
    assert.partialDeepStrictEqual(phone.state.get(shared.id)!.fields, { title: "Plan the summer trip", due: "2026-06-01" });
  });

  test("a batch that is sent again is stored once", async () => {
    const device = new Device(await signUp());
    const batch = randomUUID();
    const change = task("Only once");
    device.change(change);
    const resend = [...device.pending];
    await device.sync(batch);
    device.pending = resend;
    await device.sync(batch);
    assert.equal(await services.database.log.countDocuments({ workspace: device.account.id }), 1);
  });

  test("twenty devices writing at once leave no gap and lose nothing", async () => {
    const account = await signUp();
    const devices = Array.from({ length: 20 }, (_, index) => new Device(account).change(task(`Task ${index}`)));
    await Promise.all(devices.map((device) => device.sync()));
    const positions = await services.database.log.find({ workspace: account.id }).sort({ seq: 1 }).toArray();
    assert.deepEqual(positions.map((entry) => entry.seq), Array.from({ length: 20 }, (_, index) => index + 1));
    await Promise.all(devices.map((device) => device.sync()));
    const late = new Device(account);
    await late.sync();
    assert.equal(late.state.size, 20);
    for (const device of devices) assert.deepEqual(device.picture, late.picture);
  });

  test("changes to one task from many devices at once are all kept", async () => {
    const account = await signUp();
    const first = new Device(account);
    const shared = task("Shared");
    await first.change(shared).sync();
    await Promise.all(Array.from({ length: 12 }, (_, index) => new Device(account).change(set(shared.id, { [`tag:t${index}`]: true })).sync()));
    const { body } = await call("GET", `/tasks/${shared.id}`, { token: account.token });
    assert.equal(body.tags.length, 12);
  });

  test("a change that reached the log but not the state is repaired by the next request", async () => {
    const account = await signUp();
    const change = task("Written just before the crash");
    await services.database.log.insertOne({ workspace: account.id, seq: 1, batch: randomUUID(), by: "test", at: new Date(), ops: [stamp(change, new Clock())] });
    assert.equal((await call("GET", `/tasks/${change.id}`, { token: account.token })).body.title, "Written just before the crash");
  });

  test("a device far behind catches up in several pages", async () => {
    const account = await signUp();
    const reader = new Device(account);
    await reader.sync();
    const clock = new Clock();
    const entries = Array.from({ length: 450 }, (_, index) => ({ workspace: account.id, seq: index + 1, batch: randomUUID(), by: "test", at: new Date(), ops: [stamp(task(`Task ${index}`), clock)] }));
    await services.database.log.insertMany(entries);
    await reader.sync();
    assert.equal(reader.state.size, 450);
    assert.equal(reader.cursor, 450);
  });

  test("a clock that runs ahead is turned away with the right time", async () => {
    const { token } = await signUp();
    const clock = new Clock(undefined, () => Date.now() + 3_600_000);
    const { status, body } = await call("POST", "/sync", { token, body: { cursor: 0, batch: { id: randomUUID(), ops: [stamp(task("From the future"), clock)] } } });
    assert.equal(status, 409);
    assert.equal(body.code, "clock_ahead");
    assert.ok(Math.abs(body.time - Date.now()) < 5_000);
  });

  test("fields that do not exist, or hold nonsense, are refused", async () => {
    const { token } = await signUp();
    for (const fields of [{ owner: "someone" }, { title: "" }, { due: "2026-02-30" }, { "tag:$where": true }, { "after:x": true }]) {
      const { status } = await call("POST", "/sync", { token, body: { cursor: 0, batch: { id: randomUUID(), ops: [{ kind: "task", id: randomUUID(), at: new Clock().tick(), set: fields }] } } });
      assert.equal(status, 422, JSON.stringify(fields));
    }
  });

  test("deleting forever removes the text from the log as well", async () => {
    const device = new Device(await signUp());
    const secret = task("A secret worth forgetting");
    await device.change(secret).sync();
    await device.change(set(secret.id, { notes: "More about the secret" })).sync();
    await device.change(set(secret.id, { gone: true })).sync();
    const { log, entities } = services.database;
    const stored = JSON.stringify([await log.find({ workspace: device.account.id }).toArray(), await entities.find({ workspace: device.account.id }).toArray()]);
    assert.ok(!stored.includes("secret"));
    assert.equal((await call("GET", `/tasks/${secret.id}`, { token: device.account.token })).status, 404);
  });

  test("open tabs hear about changes, and about being signed out", async () => {
    const account = await signUp();
    const { body: other } = await call("POST", "/auth/login", { body: { email: account.email, password: PASSWORD } });
    const live = await fetch(`${url}/api/v1/sync/live`, { headers: { authorization: `Bearer ${other.accessToken}` } });
    const reader = live.body!.pipeThrough(new TextDecoderStream()).getReader();
    const until = async (text: string) => {
      for (let seen = ""; ; ) {
        const { value, done } = await reader.read();
        seen += value ?? "";
        if (seen.includes(text)) return;
        assert.ok(!done, `the stream ended before “${text}”`);
      }
    };
    await until("connected");
    await new Device(account).change(task("Hello")).sync();
    await until("event: changed\ndata: 1");
    const sessions = await call("GET", "/sessions", { token: account.token });
    await call("DELETE", `/sessions/${sessions.body.find((session: { current: boolean }) => !session.current).id}`, { token: account.token });
    await until("event: signed-out");
  });

  test("one person's changes never reach another", async () => {
    const [mine, theirs] = await Promise.all([signUp(), signUp()]);
    const shared = task("Mine");
    await new Device(mine).change(shared).sync();
    const intruder = new Device(theirs).change(set(shared.id, { title: "Taken over" }));
    await intruder.sync();
    assert.equal((await call("GET", `/tasks/${shared.id}`, { token: mine.token })).body.title, "Mine");
  });
});
