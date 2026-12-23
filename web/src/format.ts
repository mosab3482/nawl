import { daysBetween, type Day } from "../../shared/dates.ts";
import { parseRule } from "../../shared/recurrence.ts";
import type { Lang } from "./prefs.tsx";

const at = (day: Day) => new Date(`${day}T00:00:00Z`);

/** Latin digits and the Gregorian calendar in both languages, the way Arabic interfaces of the region mix them. */
export function createFormat(lang: Lang) {
  const locale = lang === "ar" ? "ar-u-nu-latn-ca-gregory" : "en-GB";
  const utc = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
  const number = new Intl.NumberFormat(locale);
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  const long = utc({ weekday: "long", day: "numeric", month: "long" });
  const short = utc({ day: "numeric", month: "short" });
  const withYear = utc({ day: "numeric", month: "short", year: "numeric" });
  const weekday = utc({ weekday: "long" });
  const shortWeekday = utc({ weekday: "short" });
  const month = utc({ month: "long", year: "numeric" });
  const instant = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const clock = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
  const relativeDay = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const list = new Intl.ListFormat(locale, { type: "conjunction" });
  const plurals = new Intl.PluralRules(lang);
  const hour = lang === "ar" ? "س" : "h";
  const minute = lang === "ar" ? "د" : "m";

  const day = (value: Day, today: Day): string => {
    const distance = daysBetween(today, value);
    if (Math.abs(distance) <= 1) return relativeDay.format(distance, "day");
    if (distance > 1 && distance < 7) return weekday.format(at(value));
    return (value.slice(0, 4) === today.slice(0, 4) ? short : withYear).format(at(value));
  };

  return {
    number: (value: number) => number.format(value),
    percent: (value: number) => percent.format(value),
    /** "Today", "Tuesday", "3 Jun": as short as it can be without being ambiguous. */
    day,
    /** The same, to stand on its own. */
    dayName: (value: Day, today: Day) => day(value, today).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()),
    longDay: (value: Day) => long.format(at(value)),
    shortDay: (value: Day) => short.format(at(value)),
    weekdayOf: (value: Day) => weekday.format(at(value)),
    /** 0 is Sunday. 4 January 1970 was one. */
    weekday: (index: number, style: "long" | "short" = "long") => (style === "long" ? weekday : shortWeekday).format(new Date(Date.UTC(1970, 0, 4 + index))),
    month: (value: Day) => month.format(at(value)),
    time: (value: string) => clock.format(new Date(`2000-01-01T${value}`)),
    timeOf: (value: string) => clock.format(new Date(value)),
    instant: (value: string) => instant.format(new Date(value)),
    list: (values: string[]) => list.format(values),
    /** 95 becomes "1 h 35 m". */
    minutes: (value: number) => {
      const hours = Math.floor(value / 60);
      const rest = value % 60;
      return [hours > 0 || value === 0 ? `${hours}\u00a0${hour}` : "", rest > 0 ? `${rest}\u00a0${minute}` : ""].filter(Boolean).join(" ");
    },
    /** Arabic has six forms, and "2 tasks" needs no number at all. `#` stands for the number. */
    count: (value: number, forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }) => (forms[plurals.select(value)] ?? forms.other).replace("#", number.format(value)),
    repeat: (text: string): string => {
      const rule = parseRule(text);
      if (!rule) return "";
      if (rule.every === "week") {
        const days = list.format(rule.days.map((index) => weekday.format(new Date(Date.UTC(1970, 0, 4 + index)))));
        return lang === "ar" ? `كل ${days}` : `Every ${days}`;
      }
      if (rule.every === "month") return lang === "ar" ? `يوم ${rule.date} من كل شهر` : `Monthly on day ${rule.date}`;
      if (rule.count % 7 === 0) {
        const weeks = rule.count / 7;
        if (lang === "ar") return weeks === 1 ? "كل أسبوع" : weeks === 2 ? "كل أسبوعين" : `كل ${weeks} أسابيع`;
        return weeks === 1 ? "Every week" : `Every ${weeks} weeks`;
      }
      if (lang === "ar") return rule.count === 1 ? "كل يوم" : rule.count === 2 ? "كل يومين" : `كل ${rule.count} ${rule.count <= 10 ? "أيام" : "يومًا"}`;
      return rule.count === 1 ? "Every day" : `Every ${rule.count} days`;
    },
  };
}

export type Format = ReturnType<typeof createFormat>;
