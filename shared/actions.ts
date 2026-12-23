import { addDays, dayOf, type Day } from "./dates.ts";
import { tagField, waitField } from "./fields.ts";
import type { Change, Fields } from "./merge.ts";
import type { Task } from "./model.ts";
import { nextDue, parseRule } from "./recurrence.ts";

/** The moment something happens: an instant, and the calendar day where the person is. */
export interface Moment {
  now: string;
  today: Day;
}

export function momentOf(date = new Date()): Moment {
  return { now: date.toISOString(), today: dayOf(date) };
}

const task = (id: string, set: Fields): Change => ({ kind: "task", id, set });

export type TaskInput = Partial<Omit<Task, "id" | "tags" | "waitsFor" | "createdAt">> & { title: string; order: string; tags?: string[] };

export function createTask(id: string, { tags = [], ...input }: TaskInput, { now }: Moment): Change {
  return task(id, { ...input, createdAt: now, ...Object.fromEntries(tags.map((tag) => [tagField(tag), true])) });
}

/**
 * The next round of a repeating task has an id that every device works out the same way. If you tick
 * the same task off on a phone and a laptop while both are offline, you get one next round, not two.
 */
export function occurrenceId(id: string, day: Day): string {
  return `${id.replace(/-r\d{8}$/, "")}-r${day.replaceAll("-", "")}`;
}

function nextRound(done: Task, today: Day): { id: string; due: Day } | null {
  const rule = done.repeat ? parseRule(done.repeat) : null;
  if (!rule) return null;
  const due = nextDue(rule, done.due ?? today, today);
  return { id: occurrenceId(done.id, due), due };
}

/** `related` holds the steps of the task and, if it exists, its next round. */
export function completeTask(done: Task, related: Iterable<Task>, { now, today }: Moment): Change[] {
  const all = [...related];
  const steps = all.filter((other) => other.parentId === done.id && !other.deletedAt);
  const finished = { doneAt: now, doneOn: today };
  const changes = [task(done.id, finished), ...steps.filter((step) => !step.doneAt).map((step) => task(step.id, finished))];

  const next = nextRound(done, today);
  if (!next) return changes;
  const again = ({ title, notes, projectId, estimate, priority, order, tags }: Task, id: string, extra: Partial<TaskInput>): Change => ({
    ...createTask(id, { title, notes, projectId, estimate, priority, order, tags, ...extra }, { now, today }),
    derived: true,
  });
  changes.push(again(done, next.id, { due: next.due, time: done.time, repeat: done.repeat }));
  for (const step of steps) changes.push(again(step, occurrenceId(step.id, next.due), { parentId: next.id }));
  if (all.find((other) => other.id === next.id)?.deletedAt) changes.push(task(next.id, { deletedAt: null }));
  return changes;
}

export function reopenTask(done: Task, related: Iterable<Task>, { now }: Moment): Change[] {
  const changes = [task(done.id, { doneAt: null, doneOn: null })];
  const next = nextRound(done, done.doneOn ?? done.due ?? now.slice(0, 10));
  const round = next && [...related].find((other) => other.id === next.id);
  if (round && !round.doneAt && !round.deletedAt) changes.push(task(round.id, { deletedAt: now }));
  return changes;
}

export const deleteTask = (id: string, { now }: Moment): Change => task(id, { deletedAt: now });
export const restoreTask = (id: string): Change => task(id, { deletedAt: null });
export const deleteForever = (id: string): Change => task(id, { gone: true });

export function setTags(current: Task, tags: string[]): Change {
  const added = tags.filter((tag) => !current.tags.includes(tag)).map((tag) => [tagField(tag), true]);
  const removed = current.tags.filter((tag) => !tags.includes(tag)).map((tag) => [tagField(tag), false]);
  return task(current.id, Object.fromEntries([...added, ...removed]));
}

export const setWait = (id: string, blocker: string, waits: boolean): Change => task(id, { [waitField(blocker)]: waits });

export const postpone = (item: Task, { today }: Moment, days = 1): Change => task(item.id, { due: addDays(today, days) });
