import { Check, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { completeTask, createTask, momentOf, reopenTask, setTags, setWait } from "../../../shared/actions.ts";
import { addDays, weekdayOf } from "../../../shared/dates.ts";
import { LIMITS, TAG_PATTERN } from "../../../shared/fields.ts";
import type { Fields, Op } from "../../../shared/merge.ts";
import type { Task } from "../../../shared/model.ts";
import { between } from "../../../shared/order.ts";
import { closesCircle } from "../../../shared/plan.ts";
import { formatRule, parseRule } from "../../../shared/recurrence.ts";
import { useActions } from "../actions.ts";
import { useStore, useToday, useView, useWorkspace } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { ICON, IconButton, Segments, SMALL_ICON } from "./ui.tsx";
import { useDraft } from "./useDraft.ts";

const ESTIMATES = [15, 30, 45, 60, 120];

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="panel-row">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span className="panel-label">{label}</span>}
      <div>{children}</div>
    </div>
  );
}

/** Everything about one task. Each change is saved as it is made. */
export function TaskPanel({ task, onClose }: { task: Task; onClose(): void }) {
  const store = useStore();
  const { tasks, byId, projects, settings, links } = useView(store);
  const actions = useActions();
  const today = useToday();
  const { t, f } = usePrefs();
  const panel = useRef<HTMLElement>(null);
  const set = (fields: Fields) => void store.run({ kind: "task", id: task.id, set: fields });
  const title = useDraft(task.title, (value) => value.trim() && set({ title: value.trim().slice(0, LIMITS.title) }));
  const notes = useDraft(task.notes, (value) => set({ notes: value.slice(0, LIMITS.notes) }));

  // Focus moves into the panel, and back to the row it came from when it closes.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    return () => {
      if (!panel.current || panel.current.contains(document.activeElement) || document.activeElement === document.body) before?.focus({ preventScroll: true });
    };
  }, []);

  const steps = tasks.filter((other) => other.parentId === task.id && !other.deletedAt);
  const waits = task.waitsFor.map((id) => byId.get(id)).filter((other) => other && !other.deletedAt) as Task[];
  const candidates = tasks.filter((other) => other.id !== task.id && !other.doneAt && !other.deletedAt && !other.parentId && !task.waitsFor.includes(other.id));
  const free = candidates.filter((other) => !closesCircle(links, task.id, other.id));
  const rule = task.repeat ? parseRule(task.repeat) : null;
  const weekday = weekdayOf(task.due ?? today);
  // A week that starts on Monday has its working days until Friday. The others start on Sunday.
  const workdays = settings.weekStart === 1 ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4];
  const repeats: [string, string][] = [
    ["", t.panel.never],
    ["days:1", t.panel.everyDay],
    [formatRule({ every: "week", days: workdays }), t.panel.weekdays],
    [formatRule({ every: "week", days: [weekday] }), t.panel.everyWeek],
    [`month:${Number((task.due ?? today).slice(8))}`, t.panel.everyMonth],
  ];
  if (task.repeat && !repeats.some(([value]) => value === task.repeat)) repeats.push([task.repeat, f.repeat(task.repeat)]);

  const days = [
    { value: today, label: t.panel.today },
    { value: addDays(today, 1), label: t.panel.tomorrow },
    { value: addDays(today, 7), label: t.panel.nextWeek },
  ];

  return (
    <aside ref={panel} className="panel" aria-label={t.panel.label} tabIndex={-1} onKeyDown={(event) => event.key === "Escape" && !event.defaultPrevented && (event.stopPropagation(), onClose())}>
      <header>
        <button type="button" className={task.doneAt ? "button is-quiet is-small" : "button is-small"} onClick={() => (task.doneAt ? actions.reopen(task) : actions.finish([task]))}>
          {task.doneAt ? <RotateCcw {...ICON} size={16} /> : <Check {...ICON} size={16} />}
          {task.doneAt ? t.panel.reopen : t.panel.finish}
        </button>
        <span className="spring" />
        <IconButton
          label={t.task.delete}
          onClick={() => {
            onClose();
            actions.remove([task]);
          }}
        >
          <Trash2 {...ICON} />
        </IconButton>
        <IconButton label={t.panel.close} onClick={onClose}>
          <X {...ICON} />
        </IconButton>
      </header>

      <div className="panel-body">
        <div className="grow">
          <div aria-hidden="true">{title.value}{"\u200b"}</div>
          <textarea
            rows={1}
            aria-label={t.panel.title}
            dir="auto"
            maxLength={LIMITS.title}
            {...title}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              event.currentTarget.blur();
            }}
          />
        </div>

        <Row label={t.panel.due} htmlFor="panel-due">
          <div className="choices">
            {days.map(({ value, label }) => (
              <button key={value} type="button" className="choice" aria-pressed={task.due === value} onClick={() => set({ due: task.due === value ? null : value })}>
                {label}
              </button>
            ))}
          </div>
          <div className="pair">
            <input id="panel-due" type="date" className="input is-small" value={task.due ?? ""} onChange={(event) => set({ due: event.target.value || null })} />
            <input type="time" className="input is-small" aria-label={t.panel.time} value={task.time ?? ""} onChange={(event) => set({ time: event.target.value || null })} />
          </div>
        </Row>

        <Row label={t.panel.estimate} htmlFor="panel-estimate">
          <div className="choices">
            {ESTIMATES.map((minutes) => (
              <button key={minutes} type="button" className="choice" aria-pressed={task.estimate === minutes} onClick={() => set({ estimate: task.estimate === minutes ? null : minutes })}>
                {f.minutes(minutes)}
              </button>
            ))}
            <Minutes key={task.estimate} value={task.estimate} label={t.panel.estimateCustom} onChange={(estimate) => set({ estimate })} />
          </div>
        </Row>

        <Row label={t.panel.priority}>
          <Segments label={t.panel.priority} value={task.priority} onChange={(priority) => set({ priority })} options={[{ value: 0, label: t.panel.normal }, { value: 1, label: t.panel.high }, { value: 2, label: t.panel.urgent }]} />
        </Row>

        <Row label={t.panel.project} htmlFor="panel-project">
          <select id="panel-project" className="input is-small" value={task.projectId ?? ""} onChange={(event) => set({ projectId: event.target.value || null })}>
            <option value="">{t.panel.noProject}</option>
            {projects.filter((project) => !project.deletedAt && (!project.archivedAt || project.id === task.projectId)).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </Row>

        <Row label={t.panel.repeat} htmlFor="panel-repeat">
          <select
            id="panel-repeat"
            className="input is-small"
            value={task.repeat ?? ""}
            onChange={(event) => {
              const repeat = event.target.value || null;
              set({ repeat, ...(repeat && !task.due ? { due: today } : {}) });
            }}
          >
            {repeats.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {rule?.every === "week" && (
            <div className="weekdays" role="group" aria-label={t.panel.repeat}>
              {Array.from({ length: 7 }, (_, index) => (settings.weekStart + index) % 7).map((day) => {
                const on = rule.days.includes(day);
                return (
                  <button key={day} type="button" className="choice" aria-pressed={on} disabled={on && rule.days.length === 1} onClick={() => set({ repeat: formatRule({ every: "week", days: on ? rule.days.filter((other) => other !== day) : [...rule.days, day] }) })}>
                    {f.weekday(day, "short")}
                  </button>
                );
              })}
            </div>
          )}
        </Row>

        <Row label={t.panel.tags} htmlFor="panel-tag">
          <Tags task={task} known={[...new Set(tasks.flatMap((other) => other.tags))]} onChange={(tags) => void store.run(setTags(task, tags))} />
        </Row>

        <section>
          <h3>{t.panel.steps}</h3>
          <ul className="steps">
            {steps.map((step) => (
              <Step key={step.id} step={step} />
            ))}
          </ul>
          <Adder
            label={t.panel.addStep}
            onAdd={(text) => void store.run(createTask(crypto.randomUUID(), { title: text.slice(0, LIMITS.title), parentId: task.id, order: between(steps.at(-1)?.order ?? null, null) }, momentOf()))}
          />
        </section>

        <section>
          <h3>
            <label htmlFor="panel-waits">{t.panel.waits}</label>
          </h3>
          {waits.length > 0 && (
            <ul className="waits">
              {waits.map((other) => (
                <li key={other.id} data-done={!!other.doneAt || undefined}>
                  <bdi>{other.title}</bdi>
                  <IconButton label={t.panel.removeWait(other.title)} onClick={() => store.run(setWait(task.id, other.id, false))}>
                    <X {...SMALL_ICON} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
          <select id="panel-waits" className="input is-small" value="" disabled={free.length === 0} onChange={(event) => event.target.value && store.run(setWait(task.id, event.target.value, true))}>
            <option value="">{free.length > 0 ? t.panel.addWait : t.panel.noWait}</option>
            {free.map((other) => (
              <option key={other.id} value={other.id}>
                {other.title}
              </option>
            ))}
          </select>
          {free.length < candidates.length && <p className="hint">{t.panel.circleHint(f.count(candidates.length - free.length, t.count.tasks))}</p>}
        </section>

        <section>
          <h3>
            <label htmlFor="panel-notes">{t.panel.notes}</label>
          </h3>
          <textarea id="panel-notes" className="input" rows={5} dir={notes.value ? "auto" : undefined} maxLength={LIMITS.notes} placeholder={t.panel.notesHint} {...notes} />
        </section>

        <History key={task.id} task={task} />
      </div>
    </aside>
  );
}

function Minutes({ value, label, onChange }: { value: number | null; label: string; onChange(value: number | null): void }) {
  const [text, setText] = useState(value === null || ESTIMATES.includes(value) ? "" : String(value));
  const save = () => {
    const minutes = Math.round(Number(text));
    if (text === "" && value !== null && !ESTIMATES.includes(value)) onChange(null);
    else if (minutes >= 1 && minutes <= LIMITS.estimate && minutes !== value) onChange(minutes);
  };
  return <input id="panel-estimate" className="input is-small" type="number" inputMode="numeric" min={1} max={LIMITS.estimate} placeholder={label} value={text} onChange={(event) => setText(event.target.value)} onBlur={save} onKeyDown={(event) => event.key === "Enter" && save()} />;
}

function Tags({ task, known, onChange }: { task: Task; known: string[]; onChange(tags: string[]): void }) {
  const { t } = usePrefs();
  const [text, setText] = useState("");
  const add = () => {
    const tag = text.trim().replace(/^[@#]/, "").replace(/\s+/g, "_");
    if (TAG_PATTERN.test(tag) && !task.tags.includes(tag)) onChange([...task.tags, tag]);
    setText("");
  };
  return (
    <div className="tags">
      {task.tags.map((tag) => (
        <span key={tag} className="tag">
          <bdi>{tag}</bdi>
          <button type="button" aria-label={t.panel.removeTag(tag)} title={t.panel.removeTag(tag)} onClick={() => onChange(task.tags.filter((other) => other !== tag))}>
            <X {...SMALL_ICON} />
          </button>
        </span>
      ))}
      <input
        id="panel-tag"
        className="input is-small"
        list="known-tags"
        dir={text ? "auto" : undefined}
        maxLength={LIMITS.tag}
        placeholder={t.panel.addTag}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          add();
        }}
      />
      <datalist id="known-tags">
        {known.filter((tag) => !task.tags.includes(tag)).map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
    </div>
  );
}

function Step({ step }: { step: Task }) {
  const store = useStore();
  const { t } = usePrefs();
  const title = useDraft(step.title, (value) => value.trim() && store.run({ kind: "task", id: step.id, set: { title: value.trim() } }));
  const toggle = () => store.run(...(step.doneAt ? reopenTask(step, [], momentOf()) : completeTask(step, [], momentOf())));
  return (
    <li data-done={!!step.doneAt || undefined}>
      <input type="checkbox" checked={!!step.doneAt} aria-label={step.doneAt ? t.task.reopen(step.title) : t.task.complete(step.title)} onChange={toggle} />
      <input className="bare" dir="auto" maxLength={LIMITS.title} aria-label={t.panel.title} {...title} onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()} />
      <IconButton label={`${t.task.delete}: ${step.title}`} onClick={() => store.run({ kind: "task", id: step.id, set: { deletedAt: momentOf().now } })}>
        <X {...SMALL_ICON} />
      </IconButton>
    </li>
  );
}

function Adder({ label, onAdd }: { label: string; onAdd(text: string): void }) {
  const [text, setText] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim());
    setText("");
  };
  return (
    <form className="adder" onSubmit={submit}>
      <Plus {...ICON} />
      <input className="bare" dir={text ? "auto" : undefined} placeholder={label} aria-label={label} value={text} onChange={(event) => setText(event.target.value)} />
    </form>
  );
}

interface Entry {
  at: string;
  by: string;
  set: Op["set"];
}

/** What changed, when, and on which device. Only the server knows all of it. */
function History({ task }: { task: Task }) {
  const { client, store } = useWorkspace();
  const { t, f } = usePrefs();
  const { projects, byId } = useView(store);
  const [entries, setEntries] = useState<Entry[] | "loading" | "failed" | null>(null);
  const signedIn = store.meta.account !== null;

  const load = () => {
    setEntries("loading");
    client.call<Entry[]>("GET", `/tasks/${task.id}/history`).then(setEntries, () => setEntries("failed"));
  };

  const say = (field: string, value: Fields[string]): string => {
    if (field === "doneAt") return value ? t.change.finished : t.change.reopened;
    if (field === "deletedAt") return value ? t.change.deleted : t.change.restored;
    if (field === "order") return t.change.moved;
    const [kind, member] = field.split(/:(.*)/s);
    if (member !== undefined) {
      const name = kind === "after" ? (byId.get(member)?.title ?? "…") : member;
      const label = t.field[kind!] ?? kind!;
      return value ? t.change.set(label, name) : t.change.cleared(`${label} ${name}`);
    }
    const label = t.field[field] ?? field;
    if (value === null || value === "") return t.change.cleared(label);
    if (field === "projectId") return t.change.set(label, projects.find((project) => project.id === value)?.name ?? "…");
    if (field === "due") return t.change.set(label, f.longDay(String(value)));
    if (field === "time") return t.change.set(label, f.time(String(value)));
    if (field === "estimate") return t.change.set(label, f.minutes(Number(value)));
    if (field === "repeat") return t.change.set(label, f.repeat(String(value)));
    if (field === "priority") return t.change.set(label, [t.panel.normal, t.panel.high, t.panel.urgent][Number(value)]!);
    return t.change.set(label, String(value));
  };

  return (
    <section className="history">
      <h3>{t.panel.history}</h3>
      <p className="hint">{t.panel.created(f.instant(task.createdAt))}</p>
      {!signedIn ? (
        <p className="hint">{t.panel.historyLocal}</p>
      ) : entries === null || entries === "loading" ? (
        <button type="button" className="text-button" disabled={entries === "loading"} onClick={load}>
          {t.panel.showHistory}
        </button>
      ) : entries === "failed" ? (
        <p className="hint">{t.panel.historyFailed}</p>
      ) : (
        <ol>
          {entries.map((entry, index) => (
            <li key={index}>
              <p className="hint">
                {f.instant(entry.at)}, <bdi>{entry.by}</bdi>
              </p>
              {Object.entries(entry.set)
                .filter(([field]) => field !== "createdAt" && field !== "doneOn")
                .map(([field, value]) => (
                  <p key={field}>
                    <bdi>{say(field, value)}</bdi>
                    {field === "notes" && value !== task.notes && value && (
                      <button type="button" className="text-button" onClick={() => store.run({ kind: "task", id: task.id, set: { notes: value } })}>
                        {t.panel.restoreNotes}
                      </button>
                    )}
                  </p>
                ))}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
