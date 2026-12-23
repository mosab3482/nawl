import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { addDays, type Day } from "../../../shared/dates.ts";
import type { Task } from "../../../shared/model.ts";
import { useActions } from "../actions.ts";
import { Page } from "../components/Page.tsx";
import { QUICK_ADD, QuickAdd } from "../components/QuickAdd.tsx";
import { TaskDrag, TaskList } from "../components/TaskList.tsx";
import { ICON, IconButton } from "../components/ui.tsx";
import { useStore, useToday, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";

const DAYS = 7;

/** A week ahead. How full each day is matters more here than the order within it. */
export function Next() {
  const { tasks, byId } = useView(useStore());
  const today = useToday();
  const actions = useActions();
  const { t } = usePrefs();
  const [target, setTarget] = useState<Day | null>(null);

  const open = useMemo(() => tasks.filter((task) => !task.doneAt && !task.deletedAt && !task.parentId && task.due).sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99")), [tasks]);
  const days = Array.from({ length: DAYS }, (_, index) => addDays(today, index));
  const late = open.filter((task) => task.due! < today);
  const later = open.filter((task) => task.due! > days.at(-1)!).sort((a, b) => a.due!.localeCompare(b.due!));

  return (
    <Page title={t.nav.next} detail={t.next.hint}>
      <QuickAdd day={target && target >= today ? target : addDays(today, 1)} />
      <TaskDrag names={byId} onDrop={(id, day) => byId.get(id)?.due !== day && actions.move([byId.get(id)!], day)}>
        {late.length > 0 && (
          <section className="day is-late">
            <header className="section-header">
              <h2>{t.next.late}</h2>
            </header>
            <TaskList tasks={late} label={t.next.late} drag="move" />
          </section>
        )}
        {days.map((day) => (
          <DaySection
            key={day}
            day={day}
            today={today}
            tasks={open.filter((task) => task.due === day)}
            onAdd={() => {
              setTarget(day);
              document.getElementById(QUICK_ADD)?.focus();
            }}
          />
        ))}
      </TaskDrag>
      {later.length > 0 && (
        <section className="day">
          <header className="section-header">
            <h2>{t.next.later}</h2>
          </header>
          <TaskList tasks={later} label={t.next.later} />
        </section>
      )}
    </Page>
  );
}

function DaySection({ day, today, tasks, onAdd }: { day: Day; today: Day; tasks: Task[]; onAdd(): void }) {
  const { settings } = useView();
  const { t, f } = usePrefs();
  const name = day <= addDays(today, 1) ? f.dayName(day, today) : f.weekdayOf(day);
  const { setNodeRef, isOver } = useDroppable({ id: day, data: { label: name } });
  const minutes = tasks.reduce((total, task) => total + (task.estimate ?? settings.defaultEstimate), 0);
  const over = minutes > settings.capacity;
  return (
    <section ref={setNodeRef} className="day" data-over={isOver || undefined}>
      <header className="section-header">
        <h2>{name}</h2>
        <span className="day-date">{f.shortDay(day)}</span>
        <span className="spring" />
        {tasks.length > 0 && (
          <span className="day-load" data-over={over || undefined}>
            <span className="day-bar" aria-hidden="true" style={{ "--fill": Math.min(1, minutes / settings.capacity) } as CSSProperties} />
            {t.today.planned(f.minutes(minutes), f.minutes(settings.capacity))}
          </span>
        )}
        <IconButton label={`${t.add.label}: ${name}`} onClick={onAdd}>
          <Plus {...ICON} />
        </IconButton>
      </header>
      {tasks.length > 0 ? <TaskList tasks={tasks} label={name} drag="move" hideDue /> : <p className="day-empty">{t.next.empty}</p>}
    </section>
  );
}
