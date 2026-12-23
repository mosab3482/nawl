import type { Day } from "./dates.ts";
import type { Entity } from "./merge.ts";
import { byOrder, type Task } from "./model.ts";

interface Link {
  task: string;
  blocker: string;
  at: string;
}

export interface Links {
  /** For each task, the tasks it waits for. */
  waitsFor: Map<string, string[]>;
  /** Links left out because they would close a circle. */
  ignored: Link[];
}

function reaches(graph: Map<string, string[]>, from: string, to: string): boolean {
  const seen = new Set<string>();
  const queue = [from];
  while (queue.length > 0) {
    const id = queue.pop()!;
    if (id === to) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(graph.get(id) ?? []));
  }
  return false;
}

/**
 * The app refuses a link that would close a circle, but two offline devices can each add half of
 * one: A waits for B here, B waits for A there. Links are taken from oldest to newest and the one
 * that closes the circle is left out, so every device ends up ignoring the same link.
 */
export function resolveLinks(entities: Iterable<Entity>): Links {
  const links: Link[] = [];
  for (const { id, kind, fields, clocks } of entities) {
    if (kind !== "task") continue;
    for (const [field, value] of Object.entries(fields)) {
      if (value === true && field.startsWith("after:")) links.push({ task: id, blocker: field.slice(6), at: clocks[field] ?? "" });
    }
  }
  links.sort((a, b) => (a.at !== b.at ? (a.at < b.at ? -1 : 1) : a.task + a.blocker < b.task + b.blocker ? -1 : 1));

  const waitsFor = new Map<string, string[]>();
  const ignored: Link[] = [];
  for (const link of links) {
    if (reaches(waitsFor, link.blocker, link.task)) ignored.push(link);
    else waitsFor.set(link.task, [...(waitsFor.get(link.task) ?? []), link.blocker]);
  }
  return { waitsFor, ignored };
}

export function closesCircle({ waitsFor }: Links, task: string, blocker: string): boolean {
  return reaches(waitsFor, blocker, task);
}

const isOpen = (task: Task | undefined): task is Task => !!task && !task.doneAt && !task.deletedAt;

export function openBlockers(id: string, links: Links, tasks: Map<string, Task>): Task[] {
  return (links.waitsFor.get(id) ?? []).map((blocker) => tasks.get(blocker)).filter(isOpen);
}

export interface DayPlan {
  /** What fits, in the order to do it. */
  fits: Task[];
  /** What is due but does not fit. */
  over: Task[];
  /** Due, but waiting for something that is not on today's list. */
  waiting: Task[];
  /** Minutes of everything that is due and can be done. */
  minutes: number;
}

interface PlanOptions {
  today: Day;
  capacity: number;
  defaultEstimate: number;
  links: Links;
}

/**
 * Orders the day: what other tasks wait for comes before them, then urgency, then the older
 * deadline, then the clock, then the order the person chose. It fills the day until the next task
 * no longer fits; smaller tasks further down may still take the space that is left.
 */
export function planDay(all: Iterable<Task>, { today, capacity, defaultEstimate, links }: PlanOptions): DayPlan {
  const tasks = new Map([...all].map((task) => [task.id, task]));
  const due = [...tasks.values()].filter((task) => isOpen(task) && !task.parentId && task.due !== null && task.due <= today);
  due.sort(
    (a, b) =>
      b.priority - a.priority ||
      (a.due! < b.due! ? -1 : a.due! > b.due! ? 1 : 0) ||
      (a.time ?? "99").localeCompare(b.time ?? "99") ||
      byOrder(a, b),
  );

  const listed = new Set(due.map((task) => task.id));
  const ordered: Task[] = [];
  const state = new Map<string, "visiting" | "ready" | "waiting">();
  const visit = (task: Task): boolean => {
    const known = state.get(task.id);
    if (known) return known !== "waiting";
    state.set(task.id, "visiting");
    const ready = openBlockers(task.id, links, tasks).map((blocker) => listed.has(blocker.id) && visit(blocker)).every(Boolean);
    state.set(task.id, ready ? "ready" : "waiting");
    if (ready) ordered.push(task);
    return ready;
  };
  due.forEach(visit);

  const plan: DayPlan = { fits: [], over: [], waiting: due.filter((task) => state.get(task.id) === "waiting"), minutes: 0 };
  const dropped = new Set<string>();
  let used = 0;
  for (const task of ordered) {
    const minutes = task.estimate ?? defaultEstimate;
    plan.minutes += minutes;
    const blocked = openBlockers(task.id, links, tasks).some((blocker) => dropped.has(blocker.id));
    if (!blocked && used + minutes <= capacity) {
      used += minutes;
      plan.fits.push(task);
    } else {
      dropped.add(task.id);
      plan.over.push(task);
    }
  }
  return plan;
}
