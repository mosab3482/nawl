import { useMemo, useState, type CSSProperties } from "react";
import { momentOf } from "../../../../shared/actions.ts";
import type { Task } from "../../../../shared/model.ts";
import { planDay } from "../../../../shared/plan.ts";
import { home } from "../../i18n/home.ts";
import { usePrefs } from "../../prefs.tsx";
import { sampleOpen, sampleProjects } from "../../sample.ts";
import { MemoryStorage } from "../../store/storage.ts";
import { Store } from "../../store/store.ts";

/** The planner of the app, with a slider for how much the day holds. */
export function DayPlan() {
  const { lang, f, t } = usePrefs();
  const copy = home[lang].day;
  const [capacity, setCapacity] = useState(210);
  const { today } = momentOf();
  const { tasks, projects, links, byId } = useMemo(() => {
    const memory = new Store(new MemoryStorage());
    memory.run(...sampleProjects(lang), ...sampleOpen(lang, today));
    return memory.view;
  }, [lang, today]);
  const plan = planDay(tasks, { today, capacity, defaultEstimate: 30, links });

  const block = (task: Task, over: boolean) => {
    const dye = projects.find((project) => project.id === task.projectId)?.dye ?? "walnut";
    const blocker = links.waitsFor.get(task.id)?.map((id) => byId.get(id)!.title)[0];
    return (
      <li key={task.id} data-over={over || undefined} data-dye={dye} style={{ "--dye": `var(--${dye})`, "--minutes": task.estimate ?? 30 } as CSSProperties}>
        <bdi>{task.title}</bdi>
        <span>
          {f.minutes(task.estimate ?? 30)}
          {blocker && ` · ${t.task.waitsFor(blocker)}`}
        </span>
      </li>
    );
  };
  return (
    <div className="day-plan">
      <label>
        <span>
          {copy.slider} <strong>{f.minutes(capacity)}</strong>
        </span>
        <input type="range" min={60} max={360} step={30} value={capacity} aria-valuetext={f.minutes(capacity)} onChange={(event) => setCapacity(Number(event.target.value))} />
      </label>
      <div className="day-columns">
        <section>
          <h3>{copy.fits}</h3>
          <ol>{plan.fits.map((task) => block(task, false))}</ol>
        </section>
        <section>
          <h3>{copy.over}</h3>
          <ol>{plan.over.map((task) => block(task, true))}</ol>
        </section>
      </div>
    </div>
  );
}
