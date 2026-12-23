import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createTask, momentOf } from "../../shared/actions.ts";
import { MemoryStorage } from "./store/storage.ts";
import { Store } from "./store/store.ts";
import { toCsv, toJson, fromJson } from "./transfer.ts";

const filled = () => {
  const store = new Store(new MemoryStorage());
  store.run(
    { kind: "project", id: "project-1", set: { name: "المشغل", dye: "madder", motif: "eye", order: "V1", createdAt: momentOf().now } },
    createTask("task-0001", { title: 'Call "Lina", then write', order: "V1", projectId: "project-1", due: "2026-05-20", estimate: 30, tags: ["phone"] }, momentOf()),
    createTask("task-0002", { title: "=HYPERLINK(1)", order: "V2" }, momentOf()),
    { kind: "settings", id: "settings", set: { capacity: 240 } },
  );
  return store;
};

describe("saving and opening files", () => {
  test("a saved file brings everything back in an empty browser", () => {
    const store = filled();
    const other = new Store(new MemoryStorage());
    other.run(...fromJson(toJson(store.state.values()))!);
    assert.deepEqual(other.view.tasks, store.view.tasks);
    assert.deepEqual(other.view.projects, store.view.projects);
    assert.equal(other.view.settings.capacity, 240);
  });

  test("a file that is not ours, or was changed by hand, is refused", () => {
    const good = JSON.parse(toJson(filled().state.values()));
    assert.equal(fromJson("not json"), null);
    assert.equal(fromJson("{}"), null);
    assert.equal(fromJson(JSON.stringify({ ...good, entities: [{ id: "x", kind: "task", fields: {} }] })), null);
    assert.equal(fromJson(JSON.stringify({ ...good, entities: [{ id: "task-0001", kind: "task", fields: { title: 5 } }] })), null);
    assert.equal(fromJson(JSON.stringify({ ...good, entities: [{ id: "task-0001", kind: "task", fields: { gone: true } }] })), null);
  });

  test("the table opens in a spreadsheet, and no title runs as a formula", () => {
    const { tasks, projects } = filled().view;
    const lines = toCsv(tasks, projects, ["Title", "Project"]).split("\r\n");
    assert.equal(lines[0], "\ufeffTitle,Project");
    assert.match(lines[1]!, /^"Call ""Lina"", then write",المشغل,2026-05-20,,30,/);
    assert.match(lines[2]!, /^'=HYPERLINK\(1\),/);
  });
});
