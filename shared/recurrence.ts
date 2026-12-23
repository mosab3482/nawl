import { addDays, addMonths, daysBetween, weekdayOf, type Day } from "./dates.ts";

/**
 * How often a task comes back:
 *
 *   days:3        every third day
 *   week:1,4      every Monday and Thursday (0 is Sunday)
 *   month:31      on the 31st, or on the last day of a shorter month
 */
export type Rule =
  | { every: "days"; count: number }
  | { every: "week"; days: number[] }
  | { every: "month"; date: number };

export function parseRule(text: string): Rule | null {
  const [every, rest = ""] = text.split(":");
  const numbers = /^\d{1,3}(,\d)*$/.test(rest) ? rest.split(",").map(Number) : [];
  const first = numbers[0];
  if (first === undefined) return null;
  if (every === "days" && numbers.length === 1 && first >= 1 && first <= 365) return { every, count: first };
  if (every === "month" && numbers.length === 1 && first >= 1 && first <= 31) return { every, date: first };
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  if (every === "week" && sorted.every((day) => day <= 6) && sorted.join() === rest) return { every, days: sorted };
  return null;
}

export function formatRule(rule: Rule): string {
  if (rule.every === "days") return `days:${rule.count}`;
  if (rule.every === "month") return `month:${rule.date}`;
  return `week:${[...new Set(rule.days)].sort((a, b) => a - b).join()}`;
}

/**
 * The next day a task is due. A task finished late moves to its next day after today, so a week of
 * missed days does not come back as seven tasks.
 */
export function nextDue(rule: Rule, due: Day, today: Day): Day {
  const after = due > today ? due : today;
  if (rule.every === "days") {
    const steps = Math.max(1, Math.floor(daysBetween(due, today) / rule.count) + 1);
    return addDays(due, steps * rule.count);
  }
  if (rule.every === "week") {
    let next = addDays(after, 1);
    while (!rule.days.includes(weekdayOf(next))) next = addDays(next, 1);
    return next;
  }
  const sameMonth = addMonths(after, 0, rule.date);
  return sameMonth > after ? sameMonth : addMonths(after, 1, rule.date);
}

/** The first day that fits the rule, today included. */
export function firstDue(rule: Rule, today: Day): Day {
  return rule.every === "days" ? today : nextDue(rule, addDays(today, -1), addDays(today, -1));
}
