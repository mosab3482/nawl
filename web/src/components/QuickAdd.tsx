import { CalendarDays, CircleHelp, Clock, Flag, Folder, Hourglass, Plus, Repeat, Tag, X } from "lucide-react";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createTask, momentOf } from "../../../shared/actions.ts";
import type { Day } from "../../../shared/dates.ts";
import type { Change } from "../../../shared/merge.ts";
import type { Project } from "../../../shared/model.ts";
import { between } from "../../../shared/order.ts";
import { parseQuickAdd, projectKey, type QuickAdd as Parsed, type TokenType } from "../../../shared/quickAdd.ts";
import { newProject } from "../actions.ts";
import { useStore, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { useToast } from "./Toasts.tsx";
import { ICON, Popover, SMALL_ICON } from "./ui.tsx";

export const QUICK_ADD = "quick-add";

const ICONS: Record<TokenType, ReactNode> = {
  due: <CalendarDays {...SMALL_ICON} />,
  time: <Clock {...SMALL_ICON} />,
  repeat: <Repeat {...SMALL_ICON} />,
  estimate: <Hourglass {...SMALL_ICON} />,
  priority: <Flag {...SMALL_ICON} />,
  project: <Folder {...SMALL_ICON} />,
  tag: <Tag {...SMALL_ICON} />,
};

interface QuickAddProps {
  /** Where a task goes when the line itself does not say. */
  day?: Day | null;
  project?: Project | null;
  /** The home page has several of these, and only the one in the app answers the shortcut. */
  id?: string;
  placeholder?: string;
  initial?: string;
}

/** One line becomes one task. Pasting several lines makes several. */
export function QuickAdd({ day = null, project = null, id = QUICK_ADD, placeholder, initial = "" }: QuickAddProps) {
  const store = useStore();
  const { projects } = useView(store);
  const toast = useToast();
  const { t, f } = usePrefs();
  const [text, setText] = useState(initial);
  const [ignored, setIgnored] = useState<ReadonlySet<string>>(new Set());
  const input = useRef<HTMLTextAreaElement>(null);
  const help = useId();

  const lines = useMemo(() => {
    const now = new Date();
    const context = { today: momentOf(now).today, time: now.toTimeString().slice(0, 5) };
    return text.split("\n").map((line) => ({ line, parsed: line.trim() ? parseQuickAdd(line, context, ignored) : null }));
  }, [text, ignored]);
  const parsed = lines.map((line) => line.parsed).filter((line) => line !== null);
  const only = parsed.length === 1 ? parsed[0]! : null;

  const find = (name: string, among: Project[]) => among.find((candidate) => !candidate.deletedAt && projectKey(candidate.name) === projectKey(name));
  const today = momentOf().today;
  const describe = (type: TokenType, { due, time, repeat, estimate, priority, projectName }: Parsed, tokenText: string): string => {
    if (type === "due") return due ? f.dayName(due, today) : "";
    if (type === "time") return time ? f.time(time) : "";
    if (type === "repeat") return repeat ? f.repeat(repeat) : "";
    if (type === "estimate") return estimate ? f.minutes(estimate) : "";
    if (type === "priority") return priority === 2 ? t.task.urgent : t.task.high;
    if (type === "project") return find(projectName!, projects)?.name ?? t.add.newProject(projectName!.replaceAll("_", " "));
    return tokenText.slice(1);
  };

  const submit = () => {
    if (parsed.length === 0) return;
    const moment = momentOf();
    const changes: Change[] = [];
    const known = [...projects];
    let last = store.view.tasks.findLast((task) => !task.parentId)?.order ?? null;
    for (const { projectName, tokens: _, due, ...rest } of parsed) {
      let target = projectName ? find(projectName, known) : project;
      if (projectName && !target) {
        const change = newProject(crypto.randomUUID(), projectName.replaceAll("_", " "), known);
        changes.push(change);
        target = { ...(change.set as unknown as Project), id: change.id, archivedAt: null, deletedAt: null };
        known.push(target);
      }
      last = between(last, null);
      changes.push(createTask(crypto.randomUUID(), { ...rest, due: due ?? day, projectId: target?.id ?? null, order: last }, moment));
    }
    const takeBack = store.run(...changes);
    toast({ text: only ? t.add.added(only.title) : t.add.addedMany(f.count(parsed.length, t.count.tasks)), action: { label: t.common.undo, run: takeBack } });
    setText("");
    setIgnored(new Set());
    input.current?.focus();
  };

  return (
    <form
      className="quick-add"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="quick-add-box">
        <Plus {...ICON} />
        <div className="quick-add-text" dir={text ? "auto" : undefined}>
          {/* The same text behind the field, with what was understood marked in it. */}
          <div aria-hidden="true" className="quick-add-mirror">
            {lines.map(({ line, parsed: read }, index) => (
              <div key={index}>
                {highlight(line, read)}
                {line === "" && "\u200b"}
              </div>
            ))}
          </div>
          <textarea
            ref={input}
            id={id}
            rows={1}
            value={text}
            aria-label={t.add.label}
            aria-describedby={help}
            placeholder={placeholder ?? t.add.placeholder}
            enterKeyHint="done"
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit();
              } else if (event.key === "Escape") event.currentTarget.blur();
            }}
          />
        </div>
        <Popover label={t.add.what} className="icon-button" height={180} trigger={<><CircleHelp {...ICON} /><span className="hidden">{t.add.what}</span></>}>
          <p>{t.add.help}</p>
        </Popover>
        <button type="submit" className="button" disabled={parsed.length === 0}>
          {parsed.length > 1 ? t.add.many(f.count(parsed.length, t.count.tasks)) : t.add.button}
        </button>
      </div>
      <span id={help} className="hidden">
        {t.add.help}
      </span>
      {only && (
        <ul className="quick-add-chips">
          {!only.due && !only.repeat && day && <li>{ICONS.due}{f.dayName(day, today)}</li>}
          {!only.projectName && project && <li>{ICONS.project}{project.name}</li>}
          {only.tokens.map((token) => (
            <li key={token.start}>
              {ICONS[token.type]}
              <bdi>{describe(token.type, only, token.text)}</bdi>
              <button type="button" aria-label={t.add.keep(token.text)} title={t.add.keep(token.text)} onClick={() => (setIgnored(new Set([...ignored, token.text])), input.current?.focus())}>
                <X {...SMALL_ICON} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

function highlight(line: string, parsed: Parsed | null): ReactNode[] {
  const parts: ReactNode[] = [];
  let position = 0;
  for (const { start, end } of parsed?.tokens ?? []) {
    parts.push(line.slice(position, start), <mark key={start}>{line.slice(start, end)}</mark>);
    position = end;
  }
  return [...parts, line.slice(position)];
}
