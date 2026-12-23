import { SquareCheck, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "wouter";
import { addDays } from "../../../shared/dates.ts";
import type { Task } from "../../../shared/model.ts";
import { normalize } from "../../../shared/quickAdd.ts";
import { useActions } from "../actions.ts";
import { Page } from "../components/Page.tsx";
import { QuickAdd } from "../components/QuickAdd.tsx";
import { SampleOffer } from "../components/SampleOffer.tsx";
import { TaskList } from "../components/TaskList.tsx";
import { ICON, IconButton, Menu, Segments } from "../components/ui.tsx";
import { useStore, useToday, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";

const SORTS: Record<string, (a: Task, b: Task) => number> = {
  due: (a, b) => (a.due ?? "9").localeCompare(b.due ?? "9") || (a.time ?? "99").localeCompare(b.time ?? "99"),
  priority: (a, b) => b.priority - a.priority,
  age: (a, b) => b.createdAt.localeCompare(a.createdAt),
};

/** Every task, with filters that live in the address: a filtered list can be bookmarked. */
export function All() {
  const { tasks, projects } = useView(useStore());
  const today = useToday();
  const actions = useActions();
  const { t, f } = usePrefs();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [selecting, setSelecting] = useState(false);

  const query = params.get("q") ?? "";
  const project = params.get("project") ?? "";
  const tag = params.get("tag") ?? "";
  const show = params.get("show") === "done" ? "done" : "open";
  const sort = params.get("sort") ?? "";
  const set = (name: string, value: string) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );

  const live = useMemo(() => tasks.filter((task) => !task.deletedAt && !task.parentId), [tasks]);
  const words = useDeferredValue(query);
  const found = useMemo(() => {
    const parts = normalize(words).split(/\s+/).filter(Boolean);
    const list = live.filter((task) => {
      if ((task.doneAt !== null) !== (show === "done")) return false;
      if (project && task.projectId !== (project === "none" ? null : project)) return false;
      if (tag && !task.tags.includes(tag)) return false;
      const text = normalize(`${task.title} ${task.notes} ${task.tags.join(" ")}`);
      return parts.every((part) => text.includes(part));
    });
    if (show === "done") return list.sort((a, b) => b.doneAt!.localeCompare(a.doneAt!));
    return SORTS[sort] ? list.sort(SORTS[sort]) : list;
  }, [live, words, project, tag, show, sort]);

  const tags = useMemo(() => [...new Set(live.flatMap((task) => task.tags))].sort(), [live]);
  const picked = found.filter((task) => selected.has(task.id));
  const active = projects.filter((other) => !other.deletedAt && !other.archivedAt);
  const filtered = !!(query || project || tag);

  const stop = () => {
    setSelected(new Set());
    setSelecting(false);
  };
  useEffect(() => {
    if (!selecting) return;
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && !document.querySelector("dialog[open], :popover-open, .panel") && stop();
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selecting]);
  const toggle = (task: Task) => {
    setSelecting(true);
    setSelected((old) => {
      const next = new Set(old);
      if (!next.delete(task.id)) next.add(task.id);
      return next;
    });
  };
  const apply = (action: (tasks: Task[]) => void) => {
    action(picked);
    stop();
  };

  return (
    <Page title={t.nav.all} detail={f.count(found.length, show === "open" ? t.count.open : t.count.tasks)}>
      <QuickAdd project={active.find((other) => other.id === project) ?? null} />
      {live.length === 0 ? (
        <SampleOffer />
      ) : (
        <>
          <div className="filters">
            <input type="search" className="input is-small" aria-label={t.all.filter} placeholder={t.all.filter} dir={query ? "auto" : undefined} value={query} onChange={(event) => set("q", event.target.value)} />
            <select className="input is-small" aria-label={t.all.project} value={project} onChange={(event) => set("project", event.target.value)}>
              <option value="">{`${t.all.project}: ${t.all.any}`}</option>
              {active.map((other) => (
                <option key={other.id} value={other.id}>
                  {other.name}
                </option>
              ))}
              <option value="none">{t.all.noProject}</option>
            </select>
            {tags.length > 0 && (
              <select className="input is-small" aria-label={t.all.tag} value={tag} onChange={(event) => set("tag", event.target.value)}>
                <option value="">{`${t.all.tag}: ${t.all.any}`}</option>
                {tags.map((other) => (
                  <option key={other} value={other}>
                    {other}
                  </option>
                ))}
              </select>
            )}
            {show === "open" && (
              <select className="input is-small" aria-label={t.all.sort} value={sort} onChange={(event) => set("sort", event.target.value)}>
                <option value="">{`${t.all.sort}: ${t.all.byOrder}`}</option>
                <option value="due">{t.all.byDue}</option>
                <option value="priority">{t.all.byPriority}</option>
                <option value="age">{t.all.byAge}</option>
              </select>
            )}
            <Segments label={t.all.show} value={show} onChange={(value) => set("show", value === "done" ? "done" : "")} options={[{ value: "open", label: t.all.open }, { value: "done", label: t.all.done }]} />
            <IconButton label={t.task.select} aria-pressed={selecting} onClick={() => (selecting ? stop() : setSelecting(true))}>
              <SquareCheck {...ICON} />
            </IconButton>
          </div>
          {found.length === 0 ? (
            <div className="empty">
              <h2>{filtered ? t.all.none : t.all.empty}</h2>
              {filtered && (
                <>
                  <p>{t.all.noneHint}</p>
                  <button type="button" className="button is-quiet" onClick={() => setParams(show === "done" ? { show } : {}, { replace: true })}>
                    {t.all.clear}
                  </button>
                </>
              )}
            </div>
          ) : (
            <TaskList tasks={found} label={t.nav.all} {...(show === "open" && !SORTS[sort] && !selecting ? { drag: "sort" as const } : {})} selection={{ ids: selected, active: selecting, toggle }} />
          )}
        </>
      )}
      {selecting && (
        <div className="selection-bar" role="toolbar" aria-label={t.task.select}>
          <p role="status">{t.all.selected(f.number(picked.length))}</p>
          {picked.length > 0 && (
            <>
              {show === "open" && (
                <button type="button" className="button is-small" onClick={() => apply(actions.finish)}>
                  {t.all.finish}
                </button>
              )}
              <Menu
                label={t.all.move}
                className="button is-quiet is-small"
                items={() => [
                  show === "open" ? [0, 1, 7].map((days) => ({ label: [t.panel.today, t.panel.tomorrow, t.panel.nextWeek][days === 7 ? 2 : days]!, run: () => apply((list) => actions.move(list, addDays(today, days))) })) : [],
                  [...active.map((other) => ({ label: other.name, run: () => apply((list) => actions.setProject(list, other.id, other.name)) })), { label: t.all.noProject, run: () => apply((list) => actions.setProject(list, null, t.all.noProject)) }],
                ]}
              >
                {t.all.move}
              </Menu>
              <button type="button" className="button is-quiet is-danger is-small" onClick={() => apply(actions.remove)}>
                {t.all.delete}
              </button>
            </>
          )}
          <IconButton label={t.all.selectNone} onClick={stop}>
            <X {...ICON} />
          </IconButton>
        </div>
      )}
    </Page>
  );
}
