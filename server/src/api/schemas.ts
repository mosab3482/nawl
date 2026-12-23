import { z } from "zod";
import { CLOCK_PATTERN } from "../../../shared/clock.ts";
import { DYES, firstInvalidField, ID_PATTERN, LIMITS, MOTIFS, TAG_PATTERN, TIME_PATTERN } from "../../../shared/fields.ts";
import { isDay } from "../../../shared/dates.ts";
import { MAX_BATCH_OPS } from "../../../shared/protocol.ts";
import { parseRule } from "../../../shared/recurrence.ts";

export const id = z.string().regex(ID_PATTERN, "is not an id");
const day = z.string().refine(isDay, "must be a real day, like 2026-05-31").meta({ format: "date" });
const instant = z.string().meta({ format: "date-time" });

export const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const newPassword = z.string().min(10, "needs at least 10 characters").max(200);
export const language = z.enum(["ar", "en"]).default("en");

const taskFields = {
  title: z.string().trim().min(1).max(LIMITS.title),
  notes: z.string().max(LIMITS.notes),
  projectId: id.nullable(),
  due: day.nullable(),
  time: z.string().regex(TIME_PATTERN, "must look like 16:30").nullable().describe("Like 16:30"),
  estimate: z.number().int().min(1).max(LIMITS.estimate).nullable().describe("Minutes"),
  priority: z.union([z.literal(0), z.literal(1), z.literal(2)]).describe("0 normal, 1 high, 2 urgent"),
  repeat: z.string().refine((value) => parseRule(value) !== null, "must look like days:3, week:1,4 or month:31").nullable().describe("days:3 is every three days, week:1,4 is Monday and Thursday, month:31 is the 31st, or the last day of a shorter month"),
  tags: z.array(z.string().regex(TAG_PATTERN)).max(20),
  waitsFor: z.array(id).max(20).describe("Tasks that have to be finished first"),
};

export const taskPatch = z.strictObject(taskFields).partial().refine((patch) => Object.keys(patch).length > 0, "needs at least one field");
export const newTask = z.strictObject({ ...taskFields, parentId: id.nullable().describe("The task this one is a step of") }).partial().extend({ title: taskFields.title });
export const quickTask = z.strictObject({ text: z.string().trim().min(1).max(500).describe("“Send the report tomorrow 4pm #work ~45m”, or the same in Arabic") });

export const taskView = z.object({
  id,
  ...taskFields,
  parentId: id.nullable(),
  order: z.string(),
  createdAt: instant,
  doneAt: instant.nullable(),
  doneOn: day.nullable(),
  deletedAt: instant.nullable(),
  blocked: z.boolean().describe("True while a task it waits for is open"),
});

export const taskFilter = z.strictObject({
  state: z.enum(["open", "done", "deleted"]).default("open"),
  project: id.optional(),
  tag: z.string().regex(TAG_PATTERN).optional(),
  dueBefore: day.optional().describe("Tasks due on or before this day"),
  search: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  after: id.optional().describe("The id of the last task of the previous page"),
});

const projectFields = { name: z.string().trim().min(1).max(LIMITS.projectName), dye: z.enum(DYES), motif: z.enum(MOTIFS) };
export const newProject = z.strictObject(projectFields).partial().extend({ name: projectFields.name });
export const projectPatch = z.strictObject({ ...projectFields, archived: z.boolean() }).partial().refine((patch) => Object.keys(patch).length > 0, "needs at least one field");
export const projectView = z.object({ id, ...projectFields, order: z.string(), createdAt: instant, archivedAt: instant.nullable(), deletedAt: instant.nullable() });

const op = z
  .strictObject({
    kind: z.enum(["task", "project", "settings"]),
    id,
    at: z.string().regex(CLOCK_PATTERN),
    set: z.record(z.string().max(80), z.union([z.string().max(LIMITS.notes), z.number(), z.boolean(), z.null()])),
  })
  .superRefine(({ kind, id: entity, set }, context) => {
    if ((kind === "settings") !== (entity === "settings")) context.addIssue({ code: "custom", message: "settings have one fixed id", path: ["id"] });
    const field = firstInvalidField(kind, set);
    if (field !== null) context.addIssue({ code: "custom", message: "is unknown or holds a value it cannot", path: ["set", field.slice(0, 80)] });
  });

export const syncRequest = z.strictObject({
  cursor: z.number().int().min(0).nullable(),
  batch: z.strictObject({ id: z.string().min(8).max(64), ops: z.array(op).min(1).max(MAX_BATCH_OPS) }).optional(),
});
const opView = z.object({ kind: z.string(), id, at: z.string(), set: z.record(z.string(), z.unknown()) });
export const syncResponse = z.object({
  cursor: z.number().int(),
  snapshot: z.array(z.object({ id, kind: z.string(), fields: z.record(z.string(), z.unknown()), clocks: z.record(z.string(), z.string()) })).optional(),
  ops: z.array(opView),
  more: z.boolean(),
  time: z.number(),
});

export const account = z.object({ id: z.string(), email: z.string(), createdAt: instant });
export const signedIn = z.object({ accessToken: z.string(), expiresIn: z.number().describe("Seconds"), account });
export const ticket = z.object({ ticket: z.string().describe("Send it back together with the code from the email") });
