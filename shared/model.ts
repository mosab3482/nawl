import type { Dye, Motif } from "./fields.ts";
import { isGone, type Entity } from "./merge.ts";

export interface Task {
  id: string;
  title: string;
  notes: string;
  projectId: string | null;
  parentId: string | null;
  due: string | null;
  time: string | null;
  estimate: number | null;
  priority: 0 | 1 | 2;
  repeat: string | null;
  tags: string[];
  /** Tasks that have to be finished first. */
  waitsFor: string[];
  order: string;
  createdAt: string;
  doneAt: string | null;
  doneOn: string | null;
  deletedAt: string | null;
}

export interface Project {
  id: string;
  name: string;
  dye: Dye;
  motif: Motif;
  order: string;
  createdAt: string;
  archivedAt: string | null;
  deletedAt: string | null;
}

export interface Settings {
  capacity: number;
  defaultEstimate: number;
  weekStart: number;
  timeZone: string | null;
}

const EPOCH = "1970-01-01T00:00:00.000Z";

/** Every field has a fallback: a change to a task can arrive before the change that created it. */
export function toTask({ id, fields }: Entity): Task {
  const members = (prefix: string) =>
    Object.keys(fields).filter((field) => field.startsWith(prefix) && fields[field] === true).map((field) => field.slice(prefix.length)).sort();
  const f = fields as Record<string, never>;
  return {
    id,
    title: f.title ?? "",
    notes: f.notes ?? "",
    projectId: f.projectId ?? null,
    parentId: f.parentId ?? null,
    due: f.due ?? null,
    time: f.time ?? null,
    estimate: f.estimate ?? null,
    priority: f.priority ?? 0,
    repeat: f.repeat ?? null,
    tags: members("tag:"),
    waitsFor: members("after:"),
    order: f.order ?? "z",
    createdAt: f.createdAt ?? EPOCH,
    doneAt: f.doneAt ?? null,
    doneOn: f.doneOn ?? null,
    deletedAt: f.deletedAt ?? null,
  };
}

export function toProject({ id, fields }: Entity): Project {
  const f = fields as Record<string, never>;
  return {
    id,
    name: f.name ?? "",
    dye: f.dye ?? "walnut",
    motif: f.motif ?? "comb",
    order: f.order ?? "z",
    createdAt: f.createdAt ?? EPOCH,
    archivedAt: f.archivedAt ?? null,
    deletedAt: f.deletedAt ?? null,
  };
}

export function toSettings(entity: Entity | undefined): Settings {
  const f = (entity?.fields ?? {}) as Record<string, never>;
  return {
    capacity: f.capacity ?? 6 * 60,
    defaultEstimate: f.defaultEstimate ?? 30,
    weekStart: f.weekStart ?? 0,
    timeZone: f.timeZone ?? null,
  };
}

export const byOrder = (a: { order: string; id: string }, b: { order: string; id: string }): number =>
  a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : 1;

export function tasksOf(entities: Iterable<Entity>): Task[] {
  return [...entities].filter((entity) => entity.kind === "task" && !isGone(entity)).map(toTask).sort(byOrder);
}

export function projectsOf(entities: Iterable<Entity>): Project[] {
  return [...entities].filter((entity) => entity.kind === "project" && !isGone(entity)).map(toProject).sort(byOrder);
}
