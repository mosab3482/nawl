import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteForever } from "../../../shared/actions.ts";
import type { Task } from "../../../shared/model.ts";
import { useActions } from "../actions.ts";
import { Page } from "../components/Page.tsx";
import { Confirm, ICON, IconButton } from "../components/ui.tsx";
import { useStore, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";

export function Trash() {
  const store = useStore();
  const { tasks } = useView(store);
  const actions = useActions();
  const { t, f } = usePrefs();
  const [doomed, setDoomed] = useState<Task[]>([]);
  const deleted = tasks.filter((task) => task.deletedAt).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!));

  return (
    <Page
      title={t.trash.title}
      actions={
        deleted.length > 0 && (
          <button type="button" className="button is-quiet is-danger is-small" onClick={() => setDoomed(deleted)}>
            {t.trash.emptyAll}
          </button>
        )
      }
    >
      {deleted.length === 0 ? (
        <div className="empty">
          <h2>{t.trash.empty}</h2>
          <p>{t.trash.emptyHint}</p>
        </div>
      ) : (
        <ul className="tasks">
          {deleted.map((task) => (
            <li key={task.id} className="task" data-state="deleted">
              <div className="task-body">
                <p className="task-title">
                  <bdi>{task.title}</bdi>
                </p>
                <p className="task-meta">
                  <span>{f.instant(task.deletedAt!)}</span>
                </p>
              </div>
              <button type="button" className="button is-plain is-small" onClick={() => actions.restore([task])}>
                <RotateCcw {...ICON} size={16} />
                {t.trash.restore}
              </button>
              <IconButton label={`${t.trash.forever}: ${task.title}`} onClick={() => setDoomed([task])}>
                <Trash2 {...ICON} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {doomed.length > 0 && <Confirm title={t.trash.confirmTitle(f.count(doomed.length, t.count.tasks))} text={t.trash.confirmText} action={t.trash.forever} onClose={() => setDoomed([])} onConfirm={() => store.run(...doomed.map((task) => deleteForever(task.id)))} />}
    </Page>
  );
}
