/** A calendar day without a time zone: "2026-05-31". Most deadlines are days, not instants. */
export type Day = string;

const DAY_MS = 86_400_000;

export function dayOf(date: Date): Day {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The current day in a given time zone, for code that does not run on the person's device. */
export function dayIn(timeZone: string, date = new Date()): Day {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

const toUtc = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (time: number): Day => new Date(time).toISOString().slice(0, 10);

export function isDay(value: unknown): value is Day {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = toUtc(value);
  return !Number.isNaN(time) && fromUtc(time) === value;
}

export const addDays = (day: Day, count: number): Day => fromUtc(toUtc(day) + count * DAY_MS);
export const daysBetween = (from: Day, to: Day): number => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
/** 0 is Sunday. */
export const weekdayOf = (day: Day): number => new Date(toUtc(day)).getUTCDay();

/** The nth day of a month, or its last day when the month is shorter. */
export function dayInMonth(year: number, month: number, date: number): Day {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(year, month, Math.min(date, last)));
}

export function addMonths(day: Day, count: number, date = Number(day.slice(8))): Day {
  return dayInMonth(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + count, date);
}
