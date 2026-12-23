import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { addDays, dayIn } from "../../shared/dates.ts";
import { endpoints } from "../src/app.ts";
import { startServer } from "./helpers.ts";

const { call, signUp } = await startServer();
const today = dayIn("UTC");

/** A person, and short ways to act for them. */
async function person() {
  const { token } = await signUp();
  const send = (method: string, path: string, body?: unknown) => call(method, path, { token, ...(body === undefined ? {} : { body }) });
  const add = async (body: object) => (await send("POST", "/tasks", body)).body;
  return { token, send, add };
}

describe("tasks", { concurrency: true }, () => {
  test("the list works, newest first, in pages", async () => {
    const { send, add } = await person();
    for (const title of ["one", "two", "three"]) await add({ title });
    const first = await send("GET", "/tasks?limit=2");
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.tasks.map((task: { title: string }) => task.title), ["three", "two"]);
    const second = await send("GET", `/tasks?limit=2&after=${first.body.next}`);
    assert.deepEqual([second.body.tasks.map((task: { title: string }) => task.title), second.body.next], [["one"], null]);
  });

  test("a line of text becomes a task, and its project is made once", async () => {
    const { send, add } = await person();
    const report = await add({ text: "Send the report tomorrow 4pm #home_office ~45m @writing" });
    assert.partialDeepStrictEqual(report, { title: "Send the report", due: addDays(today, 1), time: "16:00", estimate: 45, tags: ["writing"] });
    const second = await add({ text: "رتّب المكتب اليوم #Home_Office" });
    assert.equal(second.projectId, report.projectId);
    const projects = await send("GET", "/projects");
    assert.deepEqual(projects.body.map((project: { name: string }) => project.name), ["home office"]);
  });

  test("filters", async () => {
    const { send, add } = await person();
    await add({ title: "Call the bank", tags: ["phone"], due: today });
    await add({ title: "كتابة المقالة", notes: "عن النسيج" });
    const titles = async (query: string) => (await send("GET", `/tasks?${query}`)).body.tasks.map((task: { title: string }) => task.title);
    assert.deepEqual(await titles("tag=phone"), ["Call the bank"]);
    assert.deepEqual(await titles(`dueBefore=${today}`), ["Call the bank"]);
    assert.deepEqual(await titles(`search=${encodeURIComponent("كتابه")}`), ["كتابة المقالة"]);
    assert.deepEqual(await titles("state=done"), []);
    assert.equal((await send("GET", "/tasks?limit=1000")).status, 422);
  });

  test("fields that belong to the server cannot be set", async () => {
    const { send, add } = await person();
    const task = await add({ title: "Mine" });
    for (const body of [{ userId: "someone" }, { id: "another-id" }, { doneAt: null }, { $set: { title: "x" } }, {}]) {
      assert.equal((await send("PATCH", `/tasks/${task.id}`, body)).status, 422, JSON.stringify(body));
    }
  });

  test("a patch changes what it names and nothing else", async () => {
    const { send, add } = await person();
    const task = await add({ title: "Draft", notes: "Keep me", tags: ["a", "b"] });
    const { body } = await send("PATCH", `/tasks/${task.id}`, { title: "Final", tags: ["b", "c"] });
    assert.partialDeepStrictEqual(body, { title: "Final", notes: "Keep me", tags: ["b", "c"] });
  });

  test("someone else's task does not exist", async () => {
    const [mine, theirs] = await Promise.all([person(), person()]);
    const task = await mine.add({ title: "Private" });
    for (const [method, path, body] of [["GET", ""], ["PATCH", "", { title: "x" }], ["DELETE", ""], ["POST", "/complete"], ["GET", "/history"]] as const) {
      assert.equal((await theirs.send(method, `/tasks/${task.id}${path}`, body)).status, 404, `${method} ${path}`);
    }
    assert.equal((await theirs.add({ title: "Mine now", projectId: "some-project" })).code, "not_found");
  });

  test("finishing a repeating task with steps makes the next round", async () => {
    const { send, add } = await person();
    const task = await add({ title: "Weekly review", due: today, repeat: "days:7" });
    await add({ title: "Empty the inbox", parentId: task.id });
    const done = await send("POST", `/tasks/${task.id}/complete`);
    assert.ok(done.body.doneAt);
    const open = (await send("GET", "/tasks")).body.tasks;
    const next = open.find((candidate: { parentId: string | null }) => candidate.parentId === null);
    assert.equal(next.due, addDays(today, 7));
    assert.deepEqual(open.filter((candidate: { parentId: string | null }) => candidate.parentId).map((step: { title: string; parentId: string }) => [step.title, step.parentId]), [["Empty the inbox", next.id]]);
    await send("POST", `/tasks/${task.id}/reopen`);
    assert.equal((await send("GET", "/tasks")).body.tasks.some((candidate: { id: string }) => candidate.id === next.id), false);
  });

  test("a task is blocked until the one it waits for is done, and circles are refused", async () => {
    const { send, add } = await person();
    const paint = await add({ title: "Paint the wall" });
    const buy = await add({ title: "Buy paint" });
    assert.equal((await send("PATCH", `/tasks/${paint.id}`, { waitsFor: [buy.id] })).body.blocked, true);
    const circle = await send("PATCH", `/tasks/${buy.id}`, { waitsFor: [paint.id] });
    assert.deepEqual([circle.status, circle.body.code], [409, "circle"]);
    await send("POST", `/tasks/${buy.id}/complete`);
    assert.equal((await send("GET", `/tasks/${paint.id}`)).body.blocked, false);
  });

  test("the trash gives things back, and the history remembers", async () => {
    const { send, add } = await person();
    const task = await add({ title: "Oops" });
    assert.equal((await send("DELETE", `/tasks/${task.id}`)).status, 204);
    assert.equal((await send("GET", "/tasks?state=deleted")).body.tasks.length, 1);
    assert.equal((await send("POST", `/tasks/${task.id}/restore`)).body.deletedAt, null);
    const history = await send("GET", `/tasks/${task.id}/history`);
    assert.deepEqual(history.body.map((entry: { set: object }) => Object.keys(entry.set)[0]), ["deletedAt", "deletedAt", "title"]);
  });

  test("deleting a project keeps its tasks", async () => {
    const { send, add } = await person();
    const task = await add({ text: "Sand the door #garage" });
    assert.equal((await send("DELETE", `/projects/${task.projectId}`)).status, 204);
    assert.equal((await send("GET", `/tasks/${task.id}`)).body.projectId, null);
    assert.deepEqual((await send("GET", "/projects")).body, []);
  });
});

describe("the calendar", () => {
  test("lists open tasks, survives special characters, and can be stopped", async () => {
    const { send, add } = await person();
    await add({ title: "Lunch; with Sara, at 1", due: today, time: "13:00", estimate: 90 });
    await add({ title: "مراجعة التقرير السنوي مع الفريق قبل إرساله إلى الإدارة يوم الخميس القادم", due: today });
    await add({ title: "Someday" });
    await add({ title: "Notes", notes: "one\rATTENDEE:two\r\nthree\nfour", due: today });
    const { pathname } = new URL((await send("POST", "/calendar")).body.url);
    const { status, body, headers } = await call("GET", pathname);
    assert.equal(status, 200);
    assert.match(headers.get("content-type")!, /^text\/calendar/);
    assert.ok(body.includes(`SUMMARY:Lunch\\; with Sara\\, at 1\r\n`) && body.includes("DURATION:PT90M"));
    assert.ok(body.includes("DESCRIPTION:one\\nATTENDEE:two\\nthree\\nfour\r\n"), "no kind of line break can start a line of its own");
    assert.equal(body.match(/BEGIN:VEVENT/g).length, 3);
    assert.ok(body.split("\r\n").every((line: string) => Buffer.byteLength(line) <= 75));
    await send("DELETE", "/calendar");
    assert.equal((await call("GET", pathname)).status, 404);
  });
});

describe("the service", { concurrency: true }, () => {
  test("errors are problem documents, never stack traces", async () => {
    const broken = await call("POST", "/auth/login", { body: "{bad", headers: { "content-type": "application/json" } });
    assert.equal(broken.status, 400);
    assert.match(broken.headers.get("content-type")!, /^application\/problem\+json/);
    assert.deepEqual(broken.body, { title: "The request could not be read. Send valid JSON.", status: 400, code: "bad_request" });
    assert.equal((await call("GET", "/nowhere")).body.code, "not_found");
    assert.equal((await call("GET", "/tasks")).status, 401);
    const { send } = await person();
    assert.equal((await send("GET", "/tasks/abc")).status, 404);
  });

  test("the document describes every endpoint", async () => {
    const { body } = await call("GET", "/openapi.json");
    const operations = Object.values(body.paths as Record<string, Record<string, { operationId: string; summary: string }>>).flatMap((path) => Object.values(path));
    assert.equal(operations.length, endpoints.length);
    assert.equal(new Set(operations.map((operation) => operation.operationId)).size, operations.length);
    assert.ok(body.paths["/tasks/{id}/complete"].post);
  });
});
