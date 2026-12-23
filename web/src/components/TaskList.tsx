import { DndContext, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useDraggable, useSensor, useSensors, type Announcements, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMemo, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { addDays } from "../../../shared/dates.ts";
import type { Task } from "../../../shared/model.ts";
import { between } from "../../../shared/order.ts";
import { openBlockers } from "../../../shared/plan.ts";
import { useActions } from "../actions.ts";
import { useStore, useToday, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { useTaskParam } from "../routing.ts";
import { TaskRow, type RowActions } from "./TaskRow.tsx";

/** Long enough for the thread to cross the row. Matches the animation in app.css. */
const LEAVE_MS = 320;

const titles = () => [...document.querySelectorAll<HTMLElement>("main [data-task]:not([inert]) .task-title")];

/** Someone working with the keyboard stays in the list when the row they are on disappears. */
function keepFocus(): void {
  const row = document.activeElement?.closest("[data-task]");
  const all = titles();
  const index = all.findIndex((title) => row?.contains(title));
  if (index >= 0) (all[index + 1] ?? all[index - 1])?.focus();
}

export function stepThroughTasks(by: 1 | -1): void {
  const all = titles();
  const index = all.findIndex((title) => title.closest("[data-task]")!.contains(document.activeElement));
  (index < 0 ? all[0] : all[index + by])?.focus();
}

export interface Selection {
  ids: ReadonlySet<string>;
  active: boolean;
  toggle(task: Task): void;
}

interface TaskListProps {
  tasks: Task[];
  label: string;
  /** "sort" reorders within the list. "move" drags to somewhere else on the page. */
  drag?: "sort" | "move";
  hideDue?: boolean;
  hideProject?: boolean;
  selection?: Selection;
}

export function TaskList({ tasks, label, drag, hideDue, hideProject, selection }: TaskListProps) {
  const store = useStore();
  const { tasks: all, byId, projects, links } = useView(store);
  const actions = useActions();
  const today = useToday();
  const { open } = useTaskParam();
  const [leaving, setLeaving] = useState<{ task: Task; index: number }[]>([]);

  const projectOf = useMemo(() => new Map(projects.filter((project) => !project.deletedAt).map((project) => [project.id, project])), [projects]);
  const stepsOf = useMemo(() => Map.groupBy(all.filter((task) => task.parentId && !task.deletedAt), (task) => task.parentId!), [all]);

  const shift = (task: Task, by: 1 | -1) => {
    const index = tasks.indexOf(task);
    const [before, after] = by === 1 ? [tasks[index + 1], tasks[index + 2]] : [tasks[index - 2], tasks[index - 1]];
    if (index < 0 || !(by === 1 ? before : after)) return;
    store.run({ kind: "task", id: task.id, set: { order: between(before?.order ?? null, after?.order ?? null) } });
  };

  const rowActions: RowActions = {
    finish(task) {
      const entry = { task, index: tasks.indexOf(task) };
      keepFocus();
      setLeaving((list) => [...list, entry]);
      setTimeout(() => setLeaving((list) => list.filter((other) => other !== entry)), LEAVE_MS);
      actions.finish([task]);
    },
    reopen: actions.reopen,
    remove(task) {
      keepFocus();
      actions.remove([task]);
    },
    move(task, due) {
      keepFocus();
      actions.move([task], due);
    },
    shift: drag === "sort" ? shift : undefined,
    select: selection?.toggle,
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const row = (event.target as HTMLElement).closest<HTMLElement>("[data-task]");
    const task = tasks.find((candidate) => candidate.id === row?.dataset.task);
    if (!task || event.ctrlKey || event.metaKey) return;
    const onTitle = (event.target as HTMLElement).matches(".task-title");
    const arrow = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : null;
    if (event.altKey && arrow && drag === "sort") shift(task, arrow);
    else if (event.altKey || event.shiftKey) return;
    else if (event.key === " " && onTitle) (task.doneAt ? rowActions.reopen : rowActions.finish)(task);
    else if (event.key === "Delete") rowActions.remove(task);
    else if (event.code === "KeyT" && !task.doneAt) rowActions.move(task, addDays(today, 1));
    else if (event.code === "KeyX" && selection) selection.toggle(task);
    else if (event.key === "Enter" && onTitle) open(task.id);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const shown = tasks.map((task) => ({ task, isLeaving: false }));
  for (const { task, index } of leaving) if (!tasks.some((other) => other.id === task.id)) shown.splice(index, 0, { task, isLeaving: true });
  if (shown.length === 0) return null;

  const Row = drag === "sort" ? SortableRow : drag === "move" ? MovableRow : TaskRow;
  const list = (
    <ul className="tasks" aria-label={label} onKeyDown={onKeyDown}>
      {shown.map(({ task, isLeaving }) => (
        <Row
          key={task.id}
          task={task}
          today={today}
          project={task.projectId ? projectOf.get(task.projectId) : undefined}
          steps={stepsOf.get(task.id)}
          blockers={task.doneAt ? undefined : openBlockers(task.id, links, byId)}
          actions={rowActions}
          hideDue={hideDue}
          hideProject={hideProject}
          selecting={selection?.active}
          selected={selection?.ids.has(task.id)}
          leaving={isLeaving}
        />
      ))}
    </ul>
  );
  if (drag !== "sort") return list;
  return (
    <TaskDrag
      names={byId}
      onDrop={(id, over) => {
        const from = tasks.findIndex((task) => task.id === id);
        const to = tasks.findIndex((task) => task.id === over);
        if (from < 0 || to < 0 || from === to) return;
        const rest = tasks.toSpliced(from, 1);
        store.run({ kind: "task", id, set: { order: between(rest[to - 1]?.order ?? null, rest[to]?.order ?? null) } });
      }}
    >
      <SortableContext items={tasks} strategy={verticalListSortingStrategy}>
        {list}
      </SortableContext>
    </TaskDrag>
  );
}

type RowProps = ComponentProps<typeof TaskRow>;

function SortableRow(props: RowProps) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: props.task.id, disabled: !!props.leaving });
  // Rows move up and down only.
  const style = { transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition };
  return <TaskRow {...props} drag={{ ref: setNodeRef, style, handle: { ref: setActivatorNodeRef, ...attributes, ...listeners }, active: isDragging }} />;
}

function MovableRow(props: RowProps) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, isDragging } = useDraggable({ id: props.task.id, disabled: !!props.leaving });
  return <TaskRow {...props} drag={{ ref: setNodeRef, style: { transform: CSS.Translate.toString(transform) }, handle: { ref: setActivatorNodeRef, ...attributes, ...listeners }, active: isDragging }} />;
}

/** Dragging with a mouse, a finger or the keyboard, and said out loud in the language of the app. */
export function TaskDrag({ names, onDrop, children }: { names: Map<string, { title: string }>; onDrop(id: string, over: string): void; children: ReactNode }) {
  const { t } = usePrefs();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const { help, picked, over, dropped, cancelled } = t.task.drags;
  const announcements: Announcements = {
    onDragStart: () => picked,
    onDragOver: ({ over: target }) => (target ? over(names.get(String(target.id))?.title ?? String(target.data.current?.label ?? "")) : undefined),
    onDragEnd: () => dropped,
    onDragCancel: () => cancelled,
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} accessibility={{ announcements, screenReaderInstructions: { draggable: help } }} onDragEnd={({ active, over: target }: DragEndEvent) => target && onDrop(String(active.id), String(target.id))}>
      {children}
    </DndContext>
  );
}
