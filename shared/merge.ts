import type { Clock } from "./clock.ts";

export type Kind = "task" | "project" | "settings";
export type Value = string | number | boolean | null;
export type Fields = Record<string, Value>;

/** What someone wants to change, before it has a time. */
export interface Change {
  kind: Kind;
  id: string;
  set: Fields;
  /** Worked out by the device, not chosen by a person. Any real change wins over it. */
  derived?: boolean;
}

/** A change with a time. This is all that ever travels between devices. */
export interface Op {
  kind: Kind;
  id: string;
  set: Fields;
  at: string;
}

export function stamp({ kind, id, set, derived }: Change, clock: Clock): Op {
  return { kind, id, set, at: derived ? clock.origin() : clock.tick() };
}

export interface Entity {
  id: string;
  kind: Kind;
  fields: Fields;
  /** For each field, the time of the change that won it. */
  clocks: Record<string, string>;
}

/** Deleting forever keeps nothing but this mark, and nothing can undo it. */
export const GONE = "gone";

export function isGone(entity: Entity | undefined): boolean {
  return entity?.fields[GONE] === true;
}

/**
 * Applies one change. The browser and the server both use this function, and it is the reason two
 * devices agree: for each field the latest change wins, so the order in which changes arrive does
 * not matter, and applying one twice does nothing.
 *
 * Returns the same object when the change has no effect.
 */
export function merge(entity: Entity | undefined, op: Op): Entity {
  if (entity && (isGone(entity) || entity.kind !== op.kind)) return entity;
  if (op.set[GONE] === true) return { id: op.id, kind: op.kind, fields: { [GONE]: true }, clocks: {} };

  let next: Entity | undefined;
  for (const [field, value] of Object.entries(op.set)) {
    const current = entity?.clocks[field];
    if (field === GONE || (current !== undefined && current >= op.at)) continue;
    next ??= { id: op.id, kind: op.kind, fields: { ...entity?.fields }, clocks: { ...entity?.clocks } };
    next.fields[field] = value;
    next.clocks[field] = op.at;
  }
  return next ?? entity ?? { id: op.id, kind: op.kind, fields: {}, clocks: {} };
}

export function mergeInto(state: Map<string, Entity>, ops: Iterable<Op>): Set<string> {
  const touched = new Set<string>();
  for (const op of ops) {
    const before = state.get(op.id);
    const after = merge(before, op);
    if (after === before) continue;
    state.set(op.id, after);
    touched.add(op.id);
  }
  return touched;
}

/** The changes that rebuild an entity from nothing, with their original times. */
export function entityToOps(entity: Entity, goneAt = ""): Op[] {
  const { id, kind } = entity;
  if (isGone(entity)) return goneAt ? [{ id, kind, at: goneAt, set: { [GONE]: true } }] : [];
  const byClock = new Map<string, Fields>();
  for (const [field, at] of Object.entries(entity.clocks)) {
    const set = byClock.get(at) ?? {};
    set[field] = entity.fields[field] ?? null;
    byClock.set(at, set);
  }
  return [...byClock].sort(([a], [b]) => (a < b ? -1 : 1)).map(([at, set]) => ({ id, kind, at, set }));
}
