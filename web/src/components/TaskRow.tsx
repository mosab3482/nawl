import { ArrowDown, ArrowUp, CalendarCheck, CalendarDays, Check, ChevronsUp, ChevronUp, Clock, Ellipsis, GripVertical, Hourglass, ListChecks, Repeat, Square, SquareCheck, Sunrise, Tag, Trash2, Unlink } from "lucide-react";
import type { CSSProperties, HTMLAttributes, Ref } from "react";
import { Link } from "wouter";
import { addDays, type Day } from "../../../shared/dates.ts";
import type { Project, Task } from "../../../shared/model.ts";
import { usePrefs } from "../prefs.tsx";
import { useTaskParam } from "../routing.ts";
import { Swatch } from "./Cloth.tsx";
import { ICON, Menu, SMALL_ICON, type MenuItem } from "./ui.tsx";

export interface RowActions {
  finish(task: Task): void;
  reopen(task: Task): void;
  remove(task: Task): void;
  move(task: Task, due: Day): void;
  /** Missing where the order is not the person's own. */
  shift?: ((task: Task, by: 1 | -1) => void) | undefined;
  select?: ((task: Task) => void) | undefined;
}

export interface Drag {
  ref: Ref<HTMLLIElement>;
  style: CSSProperties;
  handle: HTMLAttributes<HTMLButtonElement> & { ref?: Ref<HTMLButtonElement> };
  active: boolean;
}

/** A white tick would disappear on these. */
const LIGHT_DYES = new Set(["weld", "sky", "rose"]);

interface TaskRowProps {
  task: Task;
  today: Day;
  project?: Project | undefined;
  steps?: Task[] | undefined;
  blockers?: Task[] | undefined;
  actions: RowActions;
  hideDue?: boolean | undefined;
  hideProject?: boolean | undefined;
  selecting?: boolean | undefined;
  selected?: boolean | undefined;
  /** Finished a moment ago: the thread runs across the row, and then it goes. */
  leaving?: boolean | undefined;
  drag?: Drag | undefined;
}

export function TaskRow({ task, today, project, steps = [], blockers = [], actions, hideDue, hideProject, selecting, selected, leaving, drag }: TaskRowProps) {
  const { t, f } = usePrefs();
  const { href } = useTaskParam();
  const dye = project?.dye ?? "walnut";
  const done = task.doneAt !== null;
  const late = !done && task.due !== null && task.due < today;

  const items = (): MenuItem[][] => [
    done
      ? []
      : [
          ...(task.due === today ? [] : [{ label: t.task.today, icon: <CalendarCheck {...ICON} />, run: () => actions.move(task, today) }]),
          { label: t.task.tomorrow, icon: <Sunrise {...ICON} />, run: () => actions.move(task, addDays(today, 1)) },
        ],
    actions.shift && !done
      ? [
          { label: t.task.moveUp, icon: <ArrowUp {...ICON} />, run: () => actions.shift!(task, -1) },
          { label: t.task.moveDown, icon: <ArrowDown {...ICON} />, run: () => actions.shift!(task, 1) },
        ]
      : [],
    actions.select ? [{ label: t.task.select, icon: <SquareCheck {...ICON} />, run: () => actions.select!(task) }] : [],
    [{ label: t.task.delete, icon: <Trash2 {...ICON} />, danger: true, run: () => actions.remove(task) }],
  ];

  return (
    <li
      ref={drag?.ref}
      style={{ ...drag?.style, "--dye": `var(--dye-${dye})`, "--on-dye": LIGHT_DYES.has(dye) ? "#1b1326" : "#fff" } as CSSProperties}
      className="task"
      data-task={task.id}
      data-state={leaving ? "leaving" : drag?.active ? "dragging" : selected ? "selected" : done ? "done" : undefined}
      inert={leaving}
    >
      {drag && !done && (
        <button type="button" className="task-handle" aria-label={t.task.drag} title={t.task.drag} {...drag.handle}>
          <GripVertical {...ICON} />
        </button>
      )}
      {selecting ? (
        <button type="button" role="checkbox" aria-checked={!!selected} aria-label={`${t.task.select}: ${task.title}`} className="task-select" onClick={() => actions.select!(task)}>
          {selected ? <SquareCheck {...ICON} size={22} /> : <Square {...ICON} size={22} />}
        </button>
      ) : (
        <button type="button" role="checkbox" aria-checked={done || !!leaving} aria-label={done ? t.task.reopen(task.title) : t.task.complete(task.title)} className="check" onClick={() => (done ? actions.reopen(task) : actions.finish(task))}>
          <span>
            <Check size={16} strokeWidth={3} aria-hidden="true" />
          </span>
        </button>
      )}
      <div className="task-body">
        <Link className="task-title" href={href(task.id)}>
          <bdi>{task.title}</bdi>
        </Link>
        <p className="task-meta">
          {!done && task.priority > 0 && (
            <span className="is-priority">
              {task.priority === 2 ? <ChevronsUp {...SMALL_ICON} /> : <ChevronUp {...SMALL_ICON} />}
              {task.priority === 2 ? t.task.urgent : t.task.high}
            </span>
          )}
          {late ? (
            <span className="is-late">
              <CalendarDays {...SMALL_ICON} />
              {t.task.late(f.day(task.due!, today))}
            </span>
          ) : (
            !hideDue &&
            (done ? task.doneOn : task.due) && (
              <span>
                <CalendarDays {...SMALL_ICON} />
                {f.dayName((done ? task.doneOn : task.due)!, today)}
              </span>
            )
          )}
          {task.time && !done && (
            <span>
              <Clock {...SMALL_ICON} />
              {f.time(task.time)}
            </span>
          )}
          {task.estimate !== null && (
            <span>
              <Hourglass {...SMALL_ICON} />
              {f.minutes(task.estimate)}
            </span>
          )}
          {steps.length > 0 && (
            <span title={t.task.steps(f.number(steps.filter((step) => step.doneAt).length), f.number(steps.length))}>
              <ListChecks {...SMALL_ICON} />
              {f.number(steps.filter((step) => step.doneAt).length)}/{f.number(steps.length)}
            </span>
          )}
          {task.repeat && !done && (
            <span>
              <Repeat {...SMALL_ICON} />
              {f.repeat(task.repeat)}
            </span>
          )}
          {task.tags.map((tag) => (
            <span key={tag}>
              <Tag {...SMALL_ICON} />
              <bdi>{tag}</bdi>
            </span>
          ))}
          {blockers.length > 0 && (
            <span>
              <Unlink {...SMALL_ICON} />
              {t.task.waitsFor(f.list(blockers.map((blocker) => blocker.title)))}
            </span>
          )}
        </p>
      </div>
      {project && !hideProject && (
        <span className="task-project">
          <bdi>{project.name}</bdi>
          <Swatch dye={project.dye} motif={project.motif} />
        </span>
      )}
      <Menu label={t.task.more(task.title)} items={items}>
        <Ellipsis {...ICON} />
      </Menu>
    </li>
  );
}
