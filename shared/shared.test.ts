import assert from "node:assert/strict";
import { describe, test } from "node:test";
import * as fc from "fast-check";
import { completeTask, createTask, reopenTask, type Moment } from "./actions.ts";
import { Clock, CLOCK_PATTERN } from "./clock.ts";
import { bandRows, clothRows, weave } from "./cloth.ts";
import { addMonths, isDay } from "./dates.ts";
import { DYES, firstInvalidField, isField, MOTIFS } from "./fields.ts";
import { entityToOps, merge, mergeInto, stamp, type Change, type Entity, type Op } from "./merge.ts";
import { projectsOf, tasksOf, toTask } from "./model.ts";
import { between, ORDER_PATTERN } from "./order.ts";
import { closesCircle, openBlockers, planDay, resolveLinks } from "./plan.ts";
import { parseQuickAdd } from "./quickAdd.ts";
import { nextDue, parseRule } from "./recurrence.ts";

const moment = (day = "2026-05-20"): Moment => ({ now: `${day}T09:00:00.000Z`, today: day });

/** A small world in which several people change the same few things. */
const IDS = ["task-0001", "task-0002", "task-0003"];
const opArbitrary = fc
  .record({
    id: fc.constantFrom(...IDS),
    time: fc.integer({ min: 1, max: 6 }),
    node: fc.constantFrom("aaaaaaaa", "bbbbbbbb", "cccccccc"),
    field: fc.constantFrom("title", "due", "doneOn", "tag:x", "after:task-0002"),
    value: fc.constantFrom("one", "two", null, true, false),
  })
  .map(({ id, time, node, field, value }): Op => ({ kind: "task", id, at: `${String(time).padStart(9, "0")}-0000-${node}`, set: { [field]: value } }));
/** One device never stamps two changes with the same time. */
const opsArbitrary = fc.uniqueArray(opArbitrary, { maxLength: 40, selector: (op) => op.at + op.id });
const gone: Op = { kind: "task", id: "task-0001", at: "000000003-0000-aaaaaaaa", set: { gone: true } };

const replay = (ops: Op[]) => {
  const state = new Map<string, Entity>();
  mergeInto(state, ops);
  return state;
};
const shuffled = <T>(items: T[]) => fc.shuffledSubarray(items, { minLength: items.length, maxLength: items.length });
const sorted = (state: Map<string, Entity>) => Object.fromEntries([...state].filter(([, entity]) => Object.keys(entity.fields).length > 0).sort());

describe("merge", () => {
  test("the order in which changes arrive does not matter", () => {
    fc.assert(
      fc.property(opsArbitrary.chain((ops) => fc.tuple(shuffled([...ops, gone]), shuffled([...ops, gone]), shuffled(ops), fc.constant(ops))), ([a, b, c, ops]) => {
        assert.deepEqual(sorted(replay(a)), sorted(replay(b)));
        assert.deepEqual(sorted(replay(c)), sorted(replay(ops)));
      }),
      { numRuns: 500 },
    );
  });

  test("applying changes twice does nothing the second time", () => {
    fc.assert(
      fc.property(opsArbitrary, (ops) => {
        const state = replay(ops);
        assert.equal(mergeInto(state, ops).size, 0);
      }),
    );
  });

  test("an entity can be taken apart and rebuilt", () => {
    fc.assert(
      fc.property(opsArbitrary, (ops) => {
        const state = replay(ops);
        assert.deepEqual(sorted(replay([...state.values()].flatMap((entity) => entityToOps(entity)))), sorted(state));
      }),
    );
  });

  test("different fields of one task never overwrite each other", () => {
    const phone = new Clock("phone000");
    const laptop = new Clock("laptop00");
    const base = merge(undefined, stamp(createTask("task-0001", { title: "Draft", order: "V1" }, moment()), phone));
    laptop.observe(base.clocks.title!);
    const renamed: Op = { kind: "task", id: "task-0001", at: laptop.tick(), set: { title: "Final" } };
    const moved: Op = { kind: "task", id: "task-0001", at: phone.tick(), set: { due: "2026-06-01" } };
    const merged = toTask(merge(merge(base, renamed), moved));
    assert.equal(merged.due, "2026-06-01");
    assert.equal(merged.title, "Final");
  });

  test("a task deleted forever keeps none of its text and cannot come back", () => {
    const state = replay([
      { kind: "task", id: "task-0001", at: "000000001-0000-aaaaaaaa", set: { title: "Private" } },
      gone,
      { kind: "task", id: "task-0001", at: "000000009-0000-bbbbbbbb", set: { title: "Private again" } },
    ]);
    assert.deepEqual(state.get("task-0001"), { id: "task-0001", kind: "task", fields: { gone: true }, clocks: {} });
  });
});

describe("clock", () => {
  test("every stamp is later than the one before, even when the wall clock goes backwards", () => {
    let now = 1_779_000_000_000;
    const clock = new Clock("aaaaaaaa", () => now);
    const stamps = [clock.tick(), clock.tick(), ((now -= 60_000), clock.tick()), ((now += 120_000), clock.tick())];
    assert.deepEqual(stamps, stamps.toSorted());
    assert.equal(new Set(stamps).size, 4);
    for (const stamped of [...stamps, clock.origin()]) assert.match(stamped, CLOCK_PATTERN);
  });

  test("a change made after seeing another one wins over it, even on a device with a slow clock", () => {
    const fast = new Clock("fast0000", () => 2_000_000);
    const slow = new Clock("slow0000", () => 1_000_000);
    const seen = fast.tick();
    slow.observe(seen);
    assert.ok(slow.tick() > seen);
  });
});

describe("fields", () => {
  test("only known fields with sensible values are accepted", () => {
    assert.equal(firstInvalidField("task", { title: "Ok", due: "2026-02-28", "tag:عمل": true, "after:task-0002": false }), null);
    for (const [field, value] of [["title", " "], ["due", "2026-02-30"], ["priority", 3], ["estimate", 1.5], ["owner", "x"], ["tag:a.b", true], ["tag:ok", "yes"], ["repeat", "days:0"], ["time", "24:00"], ["toString", "x"], ["__proto__", "x"], ["gone", false]] as const) {
      assert.equal(isField("task", field, value), false, `${field}=${value}`);
    }
    assert.equal(isField("settings", "timeZone", "Africa/Khartoum"), true);
    assert.equal(isField("settings", "timeZone", "Mars/Base"), false);
  });
});

describe("order", () => {
  test("there is always room between two neighbours", () => {
    fc.assert(
      fc.property(fc.array(fc.nat(), { minLength: 1, maxLength: 150 }), fc.nat(), (places, seed) => {
        let state = seed;
        const random = () => (state = (state * 48271 + 11) % 2147483647) / 2147483647;
        const list: string[] = [];
        for (const place of places) {
          const index = place % (list.length + 1);
          const position = between(list[index - 1] ?? null, list[index] ?? null, random);
          assert.match(position, ORDER_PATTERN);
          list.splice(index, 0, position);
        }
        assert.deepEqual(list, list.toSorted((a, b) => (a < b ? -1 : 1)));
        assert.equal(new Set(list).size, list.length);
      }),
    );
  });

  test("inserting at one spot many times stays short", () => {
    let top = between(null, null);
    for (let index = 0; index < 500; index++) top = between(null, top);
    assert.ok(top.length < 200, `${top.length} characters`);
  });
});

describe("recurrence", () => {
  const next = (rule: string, due: string, today: string) => nextDue(parseRule(rule)!, due, today);

  test("the next day follows the rule", () => {
    assert.equal(next("days:1", "2026-05-20", "2026-05-20"), "2026-05-21");
    assert.equal(next("days:3", "2026-05-01", "2026-05-20"), "2026-05-22");
    assert.equal(next("week:1,4", "2026-05-18", "2026-05-18"), "2026-05-21");
    assert.equal(next("days:1", "0001-01-01", "2026-05-20"), "2026-05-21");
  });

  test("the 31st becomes the last day of a short month and then returns", () => {
    assert.equal(next("month:31", "2026-01-31", "2026-01-31"), "2026-02-28");
    assert.equal(next("month:31", "2026-02-28", "2026-02-28"), "2026-03-31");
    assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
  });

  test("a task finished early does not come back on the same day", () => {
    assert.equal(next("month:15", "2026-06-15", "2026-06-10"), "2026-07-15");
  });

  test("nonsense is not a rule", () => {
    for (const rule of ["", "week", "week:7", "week:4,1", "month:0", "days:400", "days:1,2", "year:1"]) assert.equal(parseRule(rule), null, rule);
  });
});

describe("repeating tasks", () => {
  const phone = new Clock("phone000");
  const laptop = new Clock("laptop00");
  const start = replay([stamp(createTask("water-plants", { title: "Water the plants", order: "V1", due: "2026-05-20", repeat: "days:1" }, moment()), phone)]);
  const finish = (state: Map<string, Entity>, id: string, clock: Clock, day = "2026-05-20") => {
    const tasks = tasksOf(state.values());
    return completeTask(tasks.find((task) => task.id === id)!, tasks, moment(day)).map((change) => stamp(change, clock));
  };

  test("finished on two offline devices, it comes back once", () => {
    const state = replay([...[...start.values()].flatMap((entity) => entityToOps(entity)), ...finish(start, "water-plants", phone), ...finish(start, "water-plants", laptop)]);
    const open = tasksOf(state.values()).filter((task) => !task.doneAt);
    assert.deepEqual(open.map((task) => [task.id, task.due]), [["water-plants-r20260521", "2026-05-21"]]);
  });

  test("a late duplicate does not undo what was done with the next round", () => {
    const first = replay([...[...start.values()].flatMap((entity) => entityToOps(entity)), ...finish(start, "water-plants", phone)]);
    const rename: Op = { kind: "task", id: "water-plants-r20260521", at: phone.tick(), set: { title: "Water the basil" } };
    mergeInto(first, [rename]);
    mergeInto(first, finish(first, "water-plants-r20260521", phone, "2026-05-21"));
    mergeInto(first, finish(start, "water-plants", laptop));
    const second = tasksOf(first.values()).find((task) => task.id === "water-plants-r20260521")!;
    assert.equal(second.title, "Water the basil");
    assert.ok(second.doneAt);
  });

  test("reopening removes the next round, and finishing again brings it back", () => {
    const state = replay([...[...start.values()].flatMap((entity) => entityToOps(entity)), ...finish(start, "water-plants", phone)]);
    const tasks = () => tasksOf(state.values());
    mergeInto(state, reopenTask(tasks().find((task) => task.id === "water-plants")!, tasks(), moment()).map((change) => stamp(change, phone)));
    assert.deepEqual(tasks().filter((task) => !task.doneAt && !task.deletedAt).map((task) => task.id), ["water-plants"]);
    mergeInto(state, finish(state, "water-plants", phone));
    assert.deepEqual(tasks().filter((task) => !task.doneAt && !task.deletedAt).map((task) => task.id), ["water-plants-r20260521"]);
  });
});

describe("planning", () => {
  const clock = new Clock("aaaaaaaa");
  const world = (...changes: Change[]) => replay(changes.map((change) => stamp(change, clock)));
  const add = (id: string, input: object = {}) => createTask(id, { title: id, order: id, due: "2026-05-20", estimate: 60, ...input }, moment());
  const wait = (id: string, blocker: string): Change => ({ kind: "task", id, set: { [`after:${blocker}`]: true } });
  const plan = (state: Map<string, Entity>, capacity: number) =>
    planDay(tasksOf(state.values()), { today: "2026-05-20", capacity, defaultEstimate: 30, links: resolveLinks(state.values()) });
  const names = (tasks: { id: string }[]) => tasks.map((task) => task.id);

  test("what others wait for comes first, and the rest follows urgency and age", () => {
    const state = world(add("aaaaaaaa"), add("bbbbbbbb", { priority: 2 }), add("cccccccc", { due: "2026-05-18" }), add("dddddddd"), wait("bbbbbbbb", "dddddddd"));
    assert.deepEqual(names(plan(state, 600).fits), ["dddddddd", "bbbbbbbb", "cccccccc", "aaaaaaaa"]);
  });

  test("a full day leaves out what does not fit, and everything that depends on it", () => {
    const state = world(add("aaaaaaaa"), add("bbbbbbbb", { estimate: 180 }), add("cccccccc", { estimate: 10 }), add("dddddddd", { estimate: 10 }), wait("cccccccc", "bbbbbbbb"));
    const day = plan(state, 90);
    assert.deepEqual([names(day.fits), names(day.over), day.minutes], [["aaaaaaaa", "dddddddd"], ["bbbbbbbb", "cccccccc"], 260]);
  });

  test("a task that waits for something later is set aside", () => {
    const state = world(add("aaaaaaaa"), add("bbbbbbbb", { due: "2026-05-29" }), wait("aaaaaaaa", "bbbbbbbb"));
    assert.deepEqual(names(plan(state, 600).waiting), ["aaaaaaaa"]);
  });

  test("a circle made by two offline devices is broken at the same place everywhere", () => {
    const changes = [add("aaaaaaaa"), add("bbbbbbbb"), wait("aaaaaaaa", "bbbbbbbb"), wait("bbbbbbbb", "aaaaaaaa")].map((change) => stamp(change, clock));
    for (const order of [changes, changes.toReversed()]) {
      const state = replay(order);
      const links = resolveLinks(state.values());
      assert.deepEqual(links.ignored.map((link) => [link.task, link.blocker]), [["bbbbbbbb", "aaaaaaaa"]]);
      const tasks = new Map(tasksOf(state.values()).map((task) => [task.id, task]));
      assert.deepEqual(names(openBlockers("aaaaaaaa", links, tasks)), ["bbbbbbbb"]);
      assert.equal(closesCircle(links, "bbbbbbbb", "aaaaaaaa"), true);
    }
  });
});

describe("cloth", () => {
  test("devices with the same tasks weave the same cloth", () => {
    const clock = new Clock("aaaaaaaa");
    const ops: Op[] = [stamp({ kind: "project", id: "project-1", set: { name: "Home", dye: "indigo", motif: "star", order: "V1" } }, clock)];
    for (let index = 0; index < 20; index++) {
      const day = `2026-05-${String(10 + (index % 6)).padStart(2, "0")}`;
      ops.push(stamp(createTask(`task-000${index}`, { title: `${index}`, order: "V1", projectId: index % 2 ? "project-1" : null }, moment(day)), clock));
      ops.push(stamp({ kind: "task", id: `task-000${index}`, set: { doneAt: `${day}T10:00:00.000Z`, doneOn: day } }, clock));
    }
    const cloth = (state: Map<string, Entity>) => clothRows(weave(tasksOf(state.values()), projectsOf(state.values())));
    fc.assert(fc.property(shuffled(ops), (order) => assert.deepEqual(cloth(replay(order)), cloth(replay(ops)))), { numRuns: 50 });
    assert.equal(new Set(cloth(replay(ops)).map((row) => row.band?.taskId)).size, 21);
  });

  test("every pattern is a clean rectangle in at most three yarns", () => {
    for (const motif of MOTIFS) {
      for (const dye of DYES) {
        const rows = bandRows({ dye, motif, shift: 0, wide: true });
        const widths = new Set(rows.map((row) => row.pattern.length).filter((width) => width > 1));
        assert.equal(widths.size, 1, motif);
        assert.ok(new Set(rows.flatMap((row) => row.pattern)).size <= 3);
      }
    }
  });
});

describe("quick add", () => {
  // A Wednesday.
  const read = (text: string, ignore?: Set<string>) => {
    const { tokens: _, ...result } = parseQuickAdd(text, { today: "2026-05-20", time: "12:00" }, ignore);
    return Object.fromEntries(Object.entries(result).filter(([, value]) => value !== null && value !== 0 && !(Array.isArray(value) && value.length === 0)));
  };
  const cases: [string, object][] = [
    ["Send the report tomorrow 4pm #work ~45m", { title: "Send the report", due: "2026-05-21", time: "16:00", projectName: "work", estimate: 45 }],
    ["أرسل التقرير بكرة ٤م #العمل ~٤٥د", { title: "أرسل التقرير", due: "2026-05-21", time: "16:00", projectName: "العمل", estimate: 45 }],
    ["Call Omar on friday @phone @family", { title: "Call Omar", due: "2026-05-22", tags: ["phone", "family"] }],
    ["اجتماع الفريق يوم الأحد القادم الساعة ١٠:٣٠ صباحًا", { title: "اجتماع الفريق", due: "2026-05-24", time: "10:30" }],
    ["Pay rent every month", { title: "Pay rent", due: "2026-05-20", repeat: "month:20" }],
    ["Gym every monday and thursday at 7am", { title: "Gym", due: "2026-05-21", time: "07:00", repeat: "week:1,4" }],
    ["رياضة كل اثنين والخميس", { title: "رياضة", due: "2026-05-21", repeat: "week:1,4" }],
    ["اشرب الدواء يوميًا", { title: "اشرب الدواء", due: "2026-05-20", repeat: "days:1" }],
    ["Renew passport 3 march", { title: "Renew passport", due: "2027-03-03" }],
    ["سداد الفاتورة ٢٥ مايو", { title: "سداد الفاتورة", due: "2026-05-25" }],
    ["زيارة الطبيب بعد أسبوعين", { title: "زيارة الطبيب", due: "2026-06-03" }],
    ["زيارة الطبيب بعد ٣ أيام", { title: "زيارة الطبيب", due: "2026-05-23" }],
    ["Fix the leak !! for 2 hours", { title: "Fix the leak", priority: 2, estimate: 120 }],
    ["مراجعة العقد !عاجل لمدة نصف ساعة", { title: "مراجعة العقد", priority: 2, estimate: 30 }],
    ["Lunch at 11", { title: "Lunch", due: "2026-05-21", time: "11:00" }],
    ["أرسل report غدًا", { title: "أرسل report", due: "2026-05-21" }],
    ["اجتماع مع لينا بكرة الساعة 3 العصر", { title: "اجتماع مع لينا", due: "2026-05-21", time: "15:00" }],
    ["سقي النباتات كل جمعة 10 الصبح", { title: "سقي النباتات", due: "2026-05-22", time: "10:00", repeat: "week:5" }],
    ["فيلم اليوم 10 بالليل", { title: "فيلم", due: "2026-05-20", time: "22:00" }],
    ["استقبال الضيوف غدا 12 بالليل", { title: "استقبال الضيوف", due: "2026-05-21", time: "00:00" }],
    ["السفر غدا 2 ليلا", { title: "السفر", due: "2026-05-21", time: "02:00" }],
    ["دفع الإيجار يوم 1 من كل شهر", { title: "دفع الإيجار", due: "2026-06-01", repeat: "month:1" }],
    ["Pay the rent on the 1st of every month !!", { title: "Pay the rent", due: "2026-06-01", priority: 2, repeat: "month:1" }],
    ["Order wool #Studio @Phone", { title: "Order wool", projectName: "Studio", tags: ["phone"] }],
    ["شراء دفتر #المدرسة @عائلة", { title: "شراء دفتر", projectName: "المدرسة", tags: ["عائلة"] }],
    ["Send invoices monthly on the 31st", { title: "Send invoices", due: "2026-05-31", repeat: "month:31" }],
  ];
  for (const [text, expected] of cases) test(text, () => assert.deepEqual(read(text), expected));

  test("ordinary words are left alone", () => {
    for (const title of ["Read Monday.com pricing", "Buy 7up", "Email bob@example.com", "Plan the march", "اقرأ كتاب مساءلة", "Watch Friday13", "Issue C# 12"]) {
      assert.deepEqual(read(title), { title });
    }
  });

  test("a line of only instructions keeps its words", () => {
    assert.deepEqual(read("tomorrow"), { title: "tomorrow" });
  });

  test("a word can be kept in the title on request", () => {
    assert.deepEqual(read("Read The Day After Tomorrow", new Set(["The Day After Tomorrow"])), { title: "Read The Day After Tomorrow" });
  });

  test("tokens point at the original text", () => {
    const text = "أرسل التقرير بكرة ٤م";
    for (const token of parseQuickAdd(text, { today: "2026-05-20", time: "12:00" }).tokens) assert.equal(text.slice(token.start, token.end), token.text);
  });

  test("any text gives a valid title and never throws", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 80 }), (text) => {
        const result = parseQuickAdd(text, { today: "2026-05-20", time: "12:00" });
        assert.ok(result.due === null || isDay(result.due));
        assert.equal(result.title === "", text.trim() === "");
      }),
    );
  });
});
