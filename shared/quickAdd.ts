import { addDays, addMonths, dayInMonth, isDay, weekdayOf, type Day } from "./dates.ts";
import { LIMITS } from "./fields.ts";
import { firstDue, formatRule, type Rule } from "./recurrence.ts";

/**
 * Reads a line such as "Send the report tomorrow 4pm #work ~45m" or "أرسل التقرير بكرة ٤م #العمل".
 * Arabic and English can be mixed in one line.
 */
export type TokenType = "due" | "time" | "repeat" | "estimate" | "priority" | "project" | "tag";

export interface Token {
  type: TokenType;
  /** Position in the original text. */
  start: number;
  end: number;
  text: string;
}

export interface QuickAdd {
  title: string;
  due: Day | null;
  time: string | null;
  estimate: number | null;
  priority: 0 | 1 | 2;
  repeat: string | null;
  projectName: string | null;
  tags: string[];
  tokens: Token[];
}

export interface QuickAddContext {
  today: Day;
  /** The current time, "HH:MM". Decides whether "at 4pm" is still ahead of us today. */
  time: string;
}

const LETTERS: Record<string, string> = { أ: "ا", إ: "ا", آ: "ا", ى: "ي", ة: "ه" };

/** Makes spellings comparable and digits Latin. Every character maps to one, so positions stay valid. */
export function normalize(text: string): string {
  return Array.from({ length: text.length }, (_, index) => {
    const char = text[index]!;
    const code = char.charCodeAt(0);
    if (code >= 0x660 && code <= 0x669) return String(code - 0x660);
    if (code >= 0x6f0 && code <= 0x6f9) return String(code - 0x6f0);
    const lower = char.toLowerCase();
    return LETTERS[char] ?? (lower.length === 1 ? lower : char);
  }).join("");
}

const WEEKDAYS: [day: number, english: string, arabic: string][] = [
  [0, "sunday", "احد"],
  [1, "monday|mon", "اثنين|اتنين"],
  [2, "tuesday|tues|tue", "ثلاثاء|ثلاثا|تلات"],
  [3, "wednesday", "اربعاء|اربعا|اربع"],
  [4, "thursday|thurs|thu", "خميس"],
  [5, "friday|fri", "جمعه"],
  [6, "saturday", "سبت"],
];
const MONTHS = [
  "january|jan|يناير", "february|feb|فبراير", "march|mar|مارس", "april|apr|ابريل", "may|مايو", "june|jun|يونيو",
  "july|jul|يوليو", "august|aug|اغسطس", "september|sept|sep|سبتمبر", "october|oct|اكتوبر", "november|nov|نوفمبر", "december|dec|ديسمبر",
];

const alternatives = (names: string[]) => names.flatMap((name) => name.split("|")).sort((a, b) => b.length - a.length).join("|");
const EN_DAY = alternatives(WEEKDAYS.map(([, english]) => english));
const AR_DAY = alternatives(WEEKDAYS.map(([, , arabic]) => arabic));
const MONTH = alternatives(MONTHS);

const weekday = (name: string) => WEEKDAYS.find(([, english, arabic]) => `${english}|${arabic}`.split("|").includes(name.replace(/^ال/, "")))![0];
const month = (name: string) => MONTHS.findIndex((names) => names.split("|").includes(name));

/** Arabic has a word for "two of" something, and none is needed for one. */
const count = (digits: string | undefined, word: string) => (digits ? Number(digits) : /ين$/.test(word) ? 2 : 1);

type Draft = Omit<QuickAdd, "tokens" | "title" | "repeat"> & { rule: ((due: Day | null) => Rule) | null };
/** Fills in the draft and returns true, or returns false when the match makes no sense after all. */
/** “original” is the text as it was written. The match itself is normalized. */
type Read = (match: RegExpExecArray, draft: Draft, context: QuickAddContext, original: string) => boolean;

interface Pattern {
  type: TokenType;
  regex: RegExp;
  read: Read;
}

const pattern = (type: TokenType, source: string, read: Read): Pattern => ({
  type,
  regex: new RegExp(`(?<=^|\\s)(?:${source})(?=\\.?(?:$|\\s)|[,،!?؟])`, "gu"),
  read,
});

const setDue = (day: (match: RegExpExecArray, today: Day) => Day): Read => (match, draft, { today }) => {
  const due = day(match, today);
  if (!isDay(due)) return false;
  draft.due = due;
  return true;
};

const setRule = (rule: (match: RegExpExecArray, today: Day) => (due: Day | null) => Rule): Read => (match, draft, { today }) => {
  draft.rule = rule(match, today);
  return true;
};

const comingWeekday = (today: Day, day: number) => addDays(today, ((day - weekdayOf(today) + 6) % 7) + 1);

function comingDate(today: Day, date: number, monthIndex: number, year?: string): Day {
  if (date < 1 || date > 31) return "";
  if (year) return dayInMonth(Number(year), monthIndex, date);
  const thisYear = dayInMonth(Number(today.slice(0, 4)), monthIndex, date);
  return thisYear >= today ? thisYear : dayInMonth(Number(today.slice(0, 4)) + 1, monthIndex, date);
}

const after = (unit: string, amount: number, today: Day): Day =>
  /^(month|شهر|شهور|اشهر)/.test(unit) ? addMonths(today, amount) : addDays(today, /^(week|اسبوع|اسابيع)/.test(unit) ? amount * 7 : amount);

const setTime: Read = (match, draft) => {
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  const half = match[3] ?? "";
  if (minute > 59 || hour > 23 || (half && (hour < 1 || hour > 12))) return false;
  const night = /ليل/.test(half);
  const morning = /^(am|ب?ال(صبح|فجر)|ص)/.test(half);
  // Midnight, and the small hours that Arabic still calls night.
  if ((morning || night) && hour === 12) hour = 0;
  else if (half && !morning && hour < 12 && !(night && hour < 5)) hour += 12;
  draft.time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return true;
};

const setEstimate = (minutes: (match: RegExpExecArray) => number): Read => (match, draft) => {
  const value = Math.round(minutes(match));
  if (value < 1 || value > LIMITS.estimate) return false;
  draft.estimate = value;
  return true;
};

const HOUR = "hours|hour|hrs|hr|h|ساعات|ساعه|س";
const MINUTE = "minutes|minute|mins|min|m|دقائق|دقايق|دقيقه|د";
const inMinutes = (amount: string, unit: string) => Number(amount) * (new RegExp(`^(${HOUR})$`).test(unit) ? 60 : 1);

/** Order matters: the first pattern to claim a piece of text keeps it. */
const PATTERNS: Pattern[] = [
  pattern("project", "[#＃]([\\p{L}\\p{M}\\p{N}_-]{1,60})", (_, draft, __, original) => ((draft.projectName = original.slice(1)), true)),
  pattern("tag", "@([\\p{L}\\p{M}\\p{N}_-]{1,32})", (_, draft, __, original) => (draft.tags.push(original.slice(1).toLowerCase()), true)),
  pattern("priority", "!!|!(?:urgent|عاجل)", (_, draft) => ((draft.priority = 2), true)),
  pattern("priority", "!(?:high|important|مهم)?", (_, draft) => ((draft.priority = Math.max(draft.priority, 1) as 1 | 2), true)),

  pattern("repeat", "every weekday|(?:on )?weekdays", setRule(() => () => ({ every: "week", days: [1, 2, 3, 4, 5] }))),
  pattern("repeat", `every ((?:${EN_DAY})(?:(?:,| and|, and) (?:${EN_DAY}))*)`, setRule((match) => {
    const days = match[1]!.split(/,? and |, /).map(weekday);
    return () => ({ every: "week", days });
  })),
  pattern("repeat", `كل (?:يوم )?((?:ال)?(?:${AR_DAY})(?: و ?(?:ال)?(?:${AR_DAY}))*)`, setRule((match) => {
    const days = match[1]!.split(/ و ?/).map(weekday);
    return () => ({ every: "week", days });
  })),
  pattern("repeat", "every (\\d{1,2}) (days|weeks)", setRule((match) => () => ({ every: "days", count: Math.max(1, Number(match[1])) * (match[2] === "weeks" ? 7 : 1) }))),
  pattern("repeat", "كل (\\d{1,2}) (يوم|ايام|اسبوع|اسابيع)", setRule((match) => () => ({ every: "days", count: Math.max(1, Number(match[1])) * (/^اس/.test(match[2]!) ? 7 : 1) }))),
  pattern("repeat", "every (?:other day|two days)|كل يومين", setRule(() => () => ({ every: "days", count: 2 }))),
  pattern("repeat", "every (?:other week|two weeks)|كل اسبوعين", setRule(() => () => ({ every: "days", count: 14 }))),
  pattern("repeat", "every day|daily|كل يوم|يومي(?:اً?|ًا)", setRule(() => () => ({ every: "days", count: 1 }))),
  pattern("repeat", "every week|weekly|كل اسبوع|اسبوعي(?:اً?|ًا)", setRule((_, today) => (due) => ({ every: "week", days: [weekdayOf(due ?? today)] }))),
  pattern("repeat", "(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(?:every|each) month|(?:every month|monthly) on (?:the )?(\\d{1,2})(?:st|nd|rd|th)?|(?:في )?(?:يوم )?(\\d{1,2}) (?:من )?كل شهر|كل شهر (?:في )?يوم (\\d{1,2})", (match, draft) => {
    const date = Number(match[1] ?? match[2] ?? match[3] ?? match[4]);
    if (date < 1 || date > 31) return false;
    draft.rule = () => ({ every: "month", date });
    return true;
  }),
  pattern("repeat", "every month|monthly|كل شهر|شهري(?:اً?|ًا)", setRule((_, today) => (due) => ({ every: "month", date: Number((due ?? today).slice(8)) }))),

  pattern("due", "(?:by |on |due )?(\\d{4}-\\d{2}-\\d{2})", setDue((match) => match[1]!)),
  pattern("due", "(?:the )?day after tomorrow|بعد (?:غد|بكره|بكرا)", setDue((_, today) => addDays(today, 2))),
  pattern("due", "(?:by |due )?(?:tomorrow|tmrw|tmr)|غد(?:اً?|ًا)?|بكره|بكرا|باكر", setDue((_, today) => addDays(today, 1))),
  pattern("due", "(?:by |due )?today|اليوم|النهارده", setDue((_, today) => today)),
  pattern("due", "in (\\d{1,3}) (days?|weeks?|months?)", setDue((match, today) => after(match[2]!, Number(match[1]), today))),
  pattern("due", "in an? (week|month)", setDue((match, today) => after(match[1]!, 1, today))),
  pattern("due", "بعد (?:(\\d{1,3}) )?(يومين|يوم|ايام|اسبوعين|اسبوع|اسابيع|شهرين|شهور|اشهر|شهر)", setDue((match, today) => after(match[2]!, count(match[1], match[2]!), today))),
  pattern("due", "next (week|month)", setDue((match, today) => after(match[1]!, 1, today))),
  pattern("due", "(?:في )?ال(اسبوع|شهر) (?:القادم|الجاي|المقبل)", setDue((match, today) => after(match[1]!, 1, today))),
  pattern("due", `(?:by |on |due )?(\\d{1,2})(?:st|nd|rd|th)? (${MONTH})(?: (\\d{4}))?`, setDue((match, today) => comingDate(today, Number(match[1]), month(match[2]!), match[3]))),
  pattern("due", `(?:by |on |due )?(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))?`, setDue((match, today) => comingDate(today, Number(match[2]), month(match[1]!), match[3]))),
  pattern("due", `(?:by |on |due |next |this )*(${EN_DAY})`, setDue((match, today) => comingWeekday(today, weekday(match[1]!)))),
  pattern("due", `(?:يوم )?(ال(?:${AR_DAY}))(?: (?:القادم|الجاي|المقبل))?`, setDue((match, today) => comingWeekday(today, weekday(match[1]!)))),

  pattern("time", "(?:at )?(\\d{1,2})(?::(\\d{2}))? ?(am|pm)", setTime),
  pattern("time", "(?:الساعه )?(\\d{1,2})(?::(\\d{2}))? ?(صباح(?:اً?|ًا)|مساءً?|ظهر(?:اً?|ًا)|عصر(?:اً?|ًا)|ليل(?:اً?|ًا)|ب?ال(?:صبح|فجر|ظهر|عصر|مغرب|عشاء?|مساء?|ليل)|ص|م)", setTime),
  pattern("time", "(?:at |الساعه )(\\d{1,2})(?::(\\d{2}))?", setTime),
  pattern("time", "(\\d{1,2}):(\\d{2})", setTime),

  pattern("estimate", "~ ?(\\d{1,2})h ?(\\d{1,2})m?", setEstimate((match) => Number(match[1]) * 60 + Number(match[2]))),
  pattern("estimate", `~ ?(\\d{1,3}(?:\\.\\d)?) ?(${HOUR}|${MINUTE})?`, setEstimate((match) => inMinutes(match[1]!, match[2] ?? "m"))),
  pattern("estimate", `(?:for|takes|لمده) (\\d{1,3}(?:\\.\\d)?) ?(${HOUR}|${MINUTE})`, setEstimate((match) => inMinutes(match[1]!, match[2]!))),
  pattern("estimate", "(?:for |takes )half an hour|لمده نصف ساعه", setEstimate(() => 30)),
  pattern("estimate", "(?:for |takes )an hour|لمده ساعه", setEstimate(() => 60)),
  pattern("estimate", "لمده ساعتين", setEstimate(() => 120)),
];

/** Kinds of token that mean one thing at a time. A second date in the line stays in the title. */
const SINGLE = new Set<TokenType>(["due", "time", "repeat", "estimate", "priority", "project"]);

/** `ignore` holds pieces of text that the person asked to keep as they are. */
export function parseQuickAdd(input: string, context: QuickAddContext, ignore: ReadonlySet<string> = new Set()): QuickAdd {
  const text = normalize(input);
  const draft: Draft = { due: null, time: null, estimate: null, priority: 0, projectName: null, tags: [], rule: null };
  const tokens: Token[] = [];
  const kept: { start: number; end: number }[] = [];

  for (const { type, regex, read } of PATTERNS) {
    regex.lastIndex = 0;
    for (let match = regex.exec(text); match; match = regex.exec(text)) {
      const start = match.index;
      const end = start + match[0].length;
      const original = input.slice(start, end);
      if (ignore.has(original)) kept.push({ start, end });
      const taken = [...tokens, ...kept].some((span) => start < span.end && span.start < end);
      const repeated = SINGLE.has(type) && tokens.some((token) => token.type === type);
      if (taken || repeated || !read(match, draft, context, original)) continue;
      tokens.push({ type, start, end, text: original });
    }
  }
  tokens.sort((a, b) => a.start - b.start);

  let title = "";
  let position = 0;
  for (const token of tokens) {
    title += `${input.slice(position, token.start)} `;
    position = token.end;
  }
  title = (title + input.slice(position)).replace(/\s+/g, " ").replace(/^[\s,،]+|[\s,،]+$/g, "").replace(/ ([,،.])/g, "$1");

  // A line that is nothing but instructions has no task in it. Keep the words.
  if (!title) return { title: input.trim().slice(0, LIMITS.title), due: null, time: null, estimate: null, priority: 0, repeat: null, projectName: null, tags: [], tokens: [] };

  const { rule: makeRule, ...rest } = draft;
  let { due } = draft;
  const rule = makeRule?.(due) ?? null;
  if (rule && due === null) due = firstDue(rule, context.today);
  if (draft.time && due === null) due = draft.time > context.time ? context.today : addDays(context.today, 1);
  return { ...rest, title: title.slice(0, LIMITS.title), due, repeat: rule && formatRule(rule), tags: [...new Set(draft.tags)], tokens };
}

/** "Home repairs" and "home_repairs" name the same project. */
export function projectKey(name: string): string {
  return normalize(name.normalize("NFC")).replace(/[\s_-]+/g, " ").trim();
}
