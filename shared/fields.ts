import { isDay } from "./dates.ts";
import { GONE, type Fields, type Kind, type Value } from "./merge.ts";
import { ORDER_PATTERN } from "./order.ts";
import { parseRule } from "./recurrence.ts";

type Check = (value: Value) => boolean;

export const LIMITS = { title: 300, notes: 10_000, projectName: 60, tag: 32, estimate: 24 * 60 } as const;

export const DYES = ["madder", "rust", "weld", "leaf", "sky", "indigo", "rose", "walnut"] as const;
export const MOTIFS = ["eye", "teeth", "waves", "glass", "steps", "grain", "comb", "star", "fish"] as const;
export type Dye = (typeof DYES)[number];
export type Motif = (typeof MOTIFS)[number];

export const ID_PATTERN = /^[0-9a-zA-Z-]{8,64}$/;
export const TAG_PATTERN = /^[\p{L}\p{M}\p{N}_-]{1,32}$/u;
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const text = (max: number, min = 0): Check => (value) => typeof value === "string" && value.length <= max && value.trim().length >= min;
const whole = (min: number, max: number): Check => (value) => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
const oneOf = (values: readonly string[]): Check => (value) => values.includes(String(value));
const orNull = (check: Check): Check => (value) => value === null || check(value);
const flag: Check = (value) => typeof value === "boolean";
const id: Check = (value) => typeof value === "string" && ID_PATTERN.test(value);
const instant: Check = (value) => typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && !Number.isNaN(Date.parse(value));
const order: Check = (value) => typeof value === "string" && ORDER_PATTERN.test(value);

const FIELDS: Record<Kind, Record<string, Check>> = {
  task: {
    title: text(LIMITS.title, 1),
    notes: text(LIMITS.notes),
    projectId: orNull(id),
    /** The task this one is a step of. */
    parentId: orNull(id),
    due: orNull(isDay),
    time: orNull((value) => typeof value === "string" && TIME_PATTERN.test(value)),
    /** Minutes. */
    estimate: orNull(whole(1, LIMITS.estimate)),
    /** 0 is normal, 1 is high, 2 is urgent. */
    priority: whole(0, 2),
    repeat: orNull((value) => typeof value === "string" && parseRule(value) !== null),
    order,
    createdAt: instant,
    doneAt: orNull(instant),
    /** The calendar day it was finished on, where the person was. The cloth is built from it. */
    doneOn: orNull(isDay),
    deletedAt: orNull(instant),
  },
  project: {
    name: text(LIMITS.projectName, 1),
    dye: oneOf(DYES),
    motif: oneOf(MOTIFS),
    order,
    createdAt: instant,
    archivedAt: orNull(instant),
    deletedAt: orNull(instant),
  },
  settings: {
    /** Minutes of work that fit in a day. */
    capacity: whole(15, 24 * 60),
    /** What a task without an estimate counts for. */
    defaultEstimate: whole(5, 480),
    weekStart: whole(0, 6),
    timeZone: (value) => {
      try {
        return typeof value === "string" && value.length <= 64 && !!new Intl.DateTimeFormat("en", { timeZone: value });
      } catch {
        return false;
      }
    },
  },
};

export const SETTINGS_ID = "settings";

/**
 * Tags and "waits for" links are sets, and each member is a field of its own. When one device adds a
 * tag while another removes a different one, both changes survive.
 */
export const tagField = (tag: string) => `tag:${tag}`;
export const waitField = (taskId: string) => `after:${taskId}`;

export function isField(kind: Kind, field: string, value: Value): boolean {
  if (field === GONE) return value === true && kind !== "settings";
  const known = Object.hasOwn(FIELDS[kind], field) ? FIELDS[kind][field] : undefined;
  if (known) return known(value);
  if (kind !== "task" || !flag(value)) return false;
  if (field.startsWith("tag:")) return TAG_PATTERN.test(field.slice(4));
  return field.startsWith("after:") && ID_PATTERN.test(field.slice(6));
}

/** The name of the first field that is unknown or holds something it cannot, or null. */
export function firstInvalidField(kind: Kind, set: Fields): string | null {
  return Object.keys(set).find((field) => !isField(kind, field, set[field] ?? null)) ?? null;
}
