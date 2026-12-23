import type { CSSProperties } from "react";
import type { Project, Task } from "../../../shared/model.ts";
import { usePrefs } from "../prefs.tsx";

interface CapacityProps {
  done: Task[];
  fits: Task[];
  over: Task[];
  projects: Map<string, Project>;
  capacity: number;
  defaultEstimate: number;
}

/** The day as one line of thread: finished, still to do, and what goes past the end of the day. */
export function Capacity({ done, fits, over, projects, capacity, defaultEstimate }: CapacityProps) {
  const { t, f } = usePrefs();
  const minutesOf = (task: Task) => task.estimate ?? defaultEstimate;
  const sum = (tasks: Task[]) => tasks.reduce((total, task) => total + minutesOf(task), 0);
  const used = sum(done) + sum(fits) + sum(over);
  const scale = Math.max(capacity, used);
  const parts = [...done.map((task) => ({ task, state: "done" })), ...fits.map((task) => ({ task, state: "open" })), ...over.map((task) => ({ task, state: "over" }))];
  return (
    <div className="capacity">
      <div className="capacity-bar" aria-hidden="true">
        {parts.map(({ task, state }) => (
          <span key={task.id} data-state={state} title={`${task.title} · ${f.minutes(minutesOf(task))}`} style={{ inlineSize: `${(minutesOf(task) / scale) * 100}%`, "--dye": `var(--dye-${(task.projectId && projects.get(task.projectId)?.dye) || "walnut"})` } as CSSProperties} />
        ))}
        {used > capacity && <i style={{ insetInlineStart: `${(capacity / scale) * 100}%` }} />}
      </div>
      <p>
        <strong>{t.today.planned(f.minutes(used), f.minutes(capacity))}</strong>
        <span>{used > capacity ? t.today.overHint(f.minutes(used - capacity)) : used < capacity ? t.today.free(f.minutes(capacity - used)) : t.next.full}</span>
      </p>
    </div>
  );
}
