import type { Task } from "../../shared/model.ts";
import { addDays } from "../../shared/dates.ts";

const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
const compact = (text: string) => text.replace(/[-:]/g, "");

/** Lines may have 75 bytes. An Arabic letter takes two, so counting characters is not enough. */
function fold(line: string): string {
  const parts: string[] = [];
  let part = "";
  let bytes = 0;
  for (const char of line) {
    const size = Buffer.byteLength(char);
    if (bytes + size > (parts.length === 0 ? 75 : 74)) {
      parts.push(part);
      part = "";
      bytes = 0;
    }
    part += char;
    bytes += size;
  }
  return [...parts, part].join("\r\n ");
}

/**
 * Open tasks with a day, as an iCalendar feed (RFC 5545). Times carry no zone on purpose: "at 16:00"
 * means 16:00 wherever the person is.
 */
export function calendarFeed(tasks: Task[], now = new Date()): string {
  const stamp = `${compact(now.toISOString().slice(0, 19))}Z`;
  const events = tasks
    .filter((task) => task.due && !task.doneAt && !task.deletedAt)
    .flatMap((task) => {
      const day = compact(task.due!);
      const when = task.time
        ? [`DTSTART:${day}T${compact(task.time)}00`, `DURATION:PT${task.estimate ?? 30}M`]
        : [`DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${compact(addDays(task.due!, 1))}`, "TRANSP:TRANSPARENT"];
      const notes = task.notes ? [`DESCRIPTION:${escape(task.notes)}`] : [];
      return ["BEGIN:VEVENT", `UID:${task.id}@nawl`, `DTSTAMP:${stamp}`, ...when, `SUMMARY:${escape(task.title)}`, ...notes, "END:VEVENT"];
    });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nawl//Tasks//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Nawl", ...events, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
