import { useMemo } from "react";
import { addDays } from "../../../shared/dates.ts";
import { weave } from "../../../shared/cloth.ts";
import { planDay } from "../../../shared/plan.ts";
import { useActions } from "../actions.ts";
import { Capacity } from "../components/Capacity.tsx";
import { Loom } from "../components/Loom.tsx";
import { Page } from "../components/Page.tsx";
import { QuickAdd } from "../components/QuickAdd.tsx";
import { SampleOffer } from "../components/SampleOffer.tsx";
import { TaskList } from "../components/TaskList.tsx";
import { useStore, useToday, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";

export function Today() {
  const store = useStore();
  const { tasks, projects, settings, links, byId } = useView(store);
  const today = useToday();
  const actions = useActions();
  const { t, f } = usePrefs();

  const live = useMemo(() => tasks.filter((task) => !task.deletedAt), [tasks]);
  const done = useMemo(() => live.filter((task) => task.doneOn === today && !task.parentId), [live, today]);
  const spent = done.reduce((total, task) => total + (task.estimate ?? settings.defaultEstimate), 0);
  const plan = useMemo(() => planDay(live, { today, capacity: Math.max(0, settings.capacity - spent), defaultEstimate: settings.defaultEstimate, links }), [live, today, settings, spent, links]);
  const bands = useMemo(() => weave(done, projects.filter((project) => !project.deletedAt)).reverse(), [done, projects]);
  const projectOf = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);
  const open = plan.fits.length + plan.over.length + plan.waiting.length;

  return (
    <Page title={t.nav.today} detail={f.longDay(today)}>
      <QuickAdd day={today} />
      {live.length === 0 ? (
        <SampleOffer />
      ) : (
        <>
          {(open > 0 || done.length > 0) && <Capacity done={done} fits={plan.fits} over={plan.over} projects={projectOf} capacity={settings.capacity} defaultEstimate={settings.defaultEstimate} />}
          {open === 0 && (
            <div className="empty">
              <h2>{done.length > 0 ? t.today.allDone : t.today.empty}</h2>
              <p>{t.today.emptyHint}</p>
            </div>
          )}
          <TaskList tasks={plan.fits} label={t.nav.today} hideDue />
          {plan.over.length > 0 && (
            <section>
              <header className="section-header">
                <h2>{t.today.over}</h2>
                <button type="button" className="button is-quiet is-small" onClick={() => actions.move(plan.over, addDays(today, 1))}>
                  {t.today.moveOver(f.count(plan.over.length, t.count.tasks))}
                </button>
              </header>
              <TaskList tasks={plan.over} label={t.today.over} hideDue />
            </section>
          )}
          {plan.waiting.length > 0 && (
            <section>
              <header className="section-header">
                <h2>{t.today.waiting}</h2>
              </header>
              <TaskList tasks={plan.waiting} label={t.today.waiting} hideDue />
            </section>
          )}
          <Loom bands={bands} onReopen={(id) => actions.reopen(byId.get(id)!)} />
        </>
      )}
    </Page>
  );
}
