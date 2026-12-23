import { firstInvalidField, ID_PATTERN, SETTINGS_ID } from "../../shared/fields.ts";
import { GONE, isGone, type Change, type Entity } from "../../shared/merge.ts";
import type { Project, Task } from "../../shared/model.ts";

const FORMAT = "nawl/1";

export function toJson(entities: Iterable<Entity>): string {
  const kept = [...entities].filter((entity) => !isGone(entity)).map(({ id, kind, fields }) => ({ id, kind, fields }));
  return JSON.stringify({ format: FORMAT, savedAt: new Date().toISOString(), entities: kept }, null, 1);
}

/** Checks every value, because the file may come from anywhere. Null when it is not one of ours. */
export function fromJson(text: string): Change[] | null {
  let data: { format?: unknown; entities?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (data?.format !== FORMAT || !Array.isArray(data.entities)) return null;
  const changes: Change[] = [];
  for (const entity of data.entities as Partial<Entity>[]) {
    const { id, kind, fields } = entity ?? {};
    if (typeof id !== "string" || typeof fields !== "object" || fields === null || GONE in fields) return null;
    if (kind !== "task" && kind !== "project" && kind !== "settings") return null;
    if (kind === "settings" ? id !== SETTINGS_ID : !ID_PATTERN.test(id)) return null;
    if (firstInvalidField(kind, fields)) return null;
    changes.push({ kind, id, set: fields });
  }
  return changes;
}

function cell(value: string | number | null): string {
  let text = String(value ?? "");
  // A spreadsheet would run a title that starts like this.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One line per task. Starts with a mark that tells spreadsheets it is UTF-8, or Arabic turns into noise. */
export function toCsv(tasks: Task[], projects: Project[], header: string[]): string {
  const names = new Map(projects.map((project) => [project.id, project.name]));
  const lines = tasks
    .filter((task) => !task.deletedAt)
    .map((task) => [task.title, task.projectId ? (names.get(task.projectId) ?? "") : "", task.due, task.time, task.estimate, task.priority, task.tags.join(" "), task.repeat, task.doneOn, task.notes]);
  return `\ufeff${[header, ...lines].map((line) => line.map(cell).join(",")).join("\r\n")}`;
}

export function download(name: string, content: Blob | string, type = "application/octet-stream"): void {
  const url = URL.createObjectURL(typeof content === "string" ? new Blob([content], { type }) : content);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
