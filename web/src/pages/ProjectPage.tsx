import { Archive, ArchiveRestore, Ellipsis, Pencil, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { momentOf } from "../../../shared/actions.ts";
import { bandRows, clothRows, weave } from "../../../shared/cloth.ts";
import { useActions } from "../actions.ts";
import { Cloth } from "../components/Cloth.tsx";
import { ClothView } from "../components/ClothView.tsx";
import { Page } from "../components/Page.tsx";
import { ProjectDialog } from "../components/ProjectDialog.tsx";
import { QuickAdd } from "../components/QuickAdd.tsx";
import { TaskList } from "../components/TaskList.tsx";
import { Confirm, ICON, Menu } from "../components/ui.tsx";
import { useStore, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { useTaskParam } from "../routing.ts";
import { NotFound } from "./NotFound.tsx";

const HEADER = { width: 6, height: 5 };

export function ProjectPage({ id }: { id: string }) {
  const { tasks, projects } = useView(useStore());
  const actions = useActions();
  const { t, f } = usePrefs();
  const [, navigate] = useLocation();
  const { open } = useTaskParam();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);

  const project = projects.find((candidate) => candidate.id === id && !candidate.deletedAt);
  const mine = useMemo(() => tasks.filter((task) => task.projectId === id && !task.deletedAt && !task.parentId), [tasks, id]);
  const unfinished = mine.filter((task) => !task.doneAt);
  const done = mine.filter((task) => task.doneAt).sort((a, b) => b.doneAt!.localeCompare(a.doneAt!));
  const header = useMemo(() => (project ? bandRows({ dye: project.dye, motif: project.motif, shift: 0, wide: false }) : []), [project]);
  const woven = useMemo(() => (project ? clothRows(weave(mine, [project])) : []), [mine, project]);
  if (!project) return <NotFound title={t.project.missing} />;

  const archive = () => {
    actions.run(t.project.archived(project.name), { kind: "project", id, set: { archivedAt: project.archivedAt ? null : momentOf().now } });
    if (!project.archivedAt) navigate("/app");
  };
  return (
    <Page
      title={project.name}
      detail={[f.count(unfinished.length, t.count.open), ...(done.length > 0 ? [`${f.number(done.length)} ${t.project.doneCount}`] : [])].join(" · ")}
      actions={
        <Menu
          label={t.project.edit}
          items={() => [
            [
              { label: t.project.edit, icon: <Pencil {...ICON} />, run: () => setDialog("edit") },
              { label: project.archivedAt ? t.project.unarchive : t.project.archive, icon: project.archivedAt ? <ArchiveRestore {...ICON} /> : <Archive {...ICON} />, run: archive },
            ],
            [{ label: t.project.delete, icon: <Trash2 {...ICON} />, danger: true, run: () => setDialog("delete") }],
          ]}
        >
          <Ellipsis {...ICON} />
        </Menu>
      }
    >
      <Cloth className="project-band" rows={header} cell={HEADER} seed={project.motif} />
      <QuickAdd project={project} />
      {unfinished.length > 0 ? (
        <TaskList tasks={unfinished} label={project.name} drag="sort" hideProject />
      ) : (
        <div className="empty">
          <h2>{t.project.empty}</h2>
        </div>
      )}
      {done.length > 0 && (
        <details className="finished">
          <summary>
            {t.project.finished} <span className="hint">{f.number(done.length)}</span>
          </summary>
          <TaskList tasks={done} label={t.project.finished} hideProject />
        </details>
      )}
      {woven.length > 0 && (
        <div className="project-cloth">
          <ClothView rows={woven} seed={id} describe={(band) => [band.title, f.longDay(band.day)]} onOpen={(band) => open(band.taskId)} />
        </div>
      )}
      {dialog === "edit" && <ProjectDialog project={project} onClose={() => setDialog(null)} />}
      {dialog === "delete" && (
        <Confirm
          title={t.project.deleteTitle(project.name)}
          text={t.project.deleteText}
          action={t.project.delete}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            actions.run(t.project.deleted(project.name), { kind: "project", id, set: { deletedAt: momentOf().now } });
            navigate("/app");
          }}
        />
      )}
    </Page>
  );
}
