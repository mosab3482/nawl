import { useMemo } from "react";
import { completeTask, deleteTask, momentOf, reopenTask, restoreTask } from "../../shared/actions.ts";
import type { Day } from "../../shared/dates.ts";
import { DYES, MOTIFS, type Dye, type Motif } from "../../shared/fields.ts";
import type { Change } from "../../shared/merge.ts";
import type { Project, Task } from "../../shared/model.ts";
import { between } from "../../shared/order.ts";
import { useToast } from "./components/Toasts.tsx";
import { useStore } from "./context.tsx";
import { usePrefs } from "./prefs.tsx";

/** What people do with tasks. Every action can be taken back from the message that confirms it. */
export function useActions() {
  const store = useStore();
  const toast = useToast();
  const { t, f } = usePrefs();
  return useMemo(() => {
    const run = (text: string, ...changes: Change[]) => {
      const takeBack = store.run(...changes);
      toast({ text, action: { label: t.common.undo, run: takeBack } });
    };
    const named = (tasks: Task[], one: (title: string) => string, many: (count: string) => string) => (tasks.length === 1 ? one(tasks[0]!.title) : many(f.count(tasks.length, t.count.tasks)));
    return {
      run,
      finish(tasks: Task[]) {
        const moment = momentOf();
        run(named(tasks, t.task.done, t.task.doneMany), ...tasks.filter((task) => !task.doneAt).flatMap((task) => completeTask(task, store.view.tasks, moment)));
      },
      reopen(task: Task) {
        run(t.task.reopened(task.title), ...reopenTask(task, store.view.tasks, momentOf()));
      },
      remove(tasks: Task[]) {
        const moment = momentOf();
        run(named(tasks, t.task.deleted, t.task.deletedMany), ...tasks.map((task) => deleteTask(task.id, moment)));
      },
      restore(tasks: Task[]) {
        run(named(tasks, t.trash.restored, t.trash.restored), ...tasks.map((task) => restoreTask(task.id)));
      },
      move(tasks: Task[], due: Day) {
        run(t.task.moved(f.day(due, momentOf().today)), ...tasks.map((task): Change => ({ kind: "task", id: task.id, set: { due } })));
      },
      setProject(tasks: Task[], projectId: string | null, name: string) {
        run(t.task.moved(name), ...tasks.map((task): Change => ({ kind: "task", id: task.id, set: { projectId } })));
      },
    };
  }, [store, toast, t, f]);
}

export type Actions = ReturnType<typeof useActions>;

/** The dye and pattern that the other projects use least. */
export function freshLook(projects: Project[]): { dye: Dye; motif: Motif } {
  const rarest = <T,>(all: readonly T[], used: T[]): T => all.toSorted((a, b) => used.filter((one) => one === a).length - used.filter((one) => one === b).length)[0]!;
  return { dye: rarest(DYES, projects.map((project) => project.dye)), motif: rarest(MOTIFS, projects.map((project) => project.motif)) };
}

export function newProject(id: string, name: string, projects: Project[], look = freshLook(projects)): Change {
  return { kind: "project", id, set: { name, ...look, order: between(projects.at(-1)?.order ?? null, null), createdAt: momentOf().now } };
}
