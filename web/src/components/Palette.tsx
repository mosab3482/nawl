import { Search } from "lucide-react";
import { Fragment, useId, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "wouter";
import { normalize } from "../../../shared/quickAdd.ts";
import { useStore, useSyncState, useView, useWorkspace } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { useTaskParam } from "../routing.ts";
import { Swatch } from "./Cloth.tsx";
import { Dialog, ICON } from "./ui.tsx";

interface Entry {
  id: string;
  group: string;
  label: string;
  detail?: ReactNode;
  run(): void;
}

const MOST = 8;

/** Finds tasks, projects and commands by any part of their words, in either script. */
export function Palette({ onClose, onNewProject, onShortcuts }: { onClose(): void; onNewProject(): void; onShortcuts(): void }) {
  const store = useStore();
  const workspace = useWorkspace();
  const state = useSyncState();
  const { tasks, projects } = useView(store);
  const { t, lang, theme, setLang, setTheme } = usePrefs();
  const [, navigate] = useLocation();
  const { open } = useTaskParam();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useId();

  const commands = useMemo((): Entry[] => {
    const command = (label: string, run: () => void): Entry => ({ id: label, group: t.palette.commands, label, run });
    const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    return [
      ...([[t.nav.today, "/app"], [t.nav.next, "/app/next"], [t.nav.all, "/app/all"], [t.nav.cloth, "/app/cloth"], [t.nav.trash, "/app/trash"], [t.nav.settings, "/app/settings"]] as const).map(([label, path]) => command(label, () => navigate(path))),
      command(t.nav.newProject, onNewProject),
      command(t.palette.undo, () => store.undo()),
      command(t.palette.redo, () => store.redo()),
      command(t.palette.theme, () => setTheme(dark ? "light" : "dark")),
      command(t.palette.language, () => setLang(lang === "ar" ? "en" : "ar")),
      command(t.palette.shortcuts, onShortcuts),
      ...(state === "local" ? [command(t.palette.signIn, () => navigate("/sign-in"))] : state === "paused" ? [command(t.palette.resume, () => workspace.ask("resume"))] : [command(t.palette.pause, () => workspace.ask("pause"))]),
      command(t.nav.home, () => navigate("/")),
    ];
  }, [t, lang, theme, state, store, workspace, navigate, onNewProject, onShortcuts, setLang, setTheme]);

  const entries = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean);
    const matches = (text: string) => words.every((word) => normalize(text).includes(word));
    const names = new Map(projects.map((project) => [project.id, project]));
    if (words.length === 0) return commands;
    const foundTasks = tasks
      .filter((task) => !task.deletedAt && !task.parentId && matches(`${task.title} ${task.tags.join(" ")} ${task.notes}`))
      // Open before finished, and a match in the title before one in the notes.
      .sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || Number(matches(b.title)) - Number(matches(a.title)))
      .slice(0, MOST)
      .map((task): Entry => {
        const project = task.projectId ? names.get(task.projectId) : undefined;
        return { id: task.id, group: t.palette.tasks, label: task.title, detail: project && !project.deletedAt ? <Swatch dye={project.dye} motif={project.motif} /> : undefined, run: () => open(task.id) };
      });
    const foundProjects = projects
      .filter((project) => !project.deletedAt && matches(project.name))
      .slice(0, MOST)
      .map((project): Entry => ({ id: project.id, group: t.palette.projects, label: project.name, detail: <Swatch dye={project.dye} motif={project.motif} />, run: () => navigate(`/app/project/${project.id}`) }));
    return [...foundTasks, ...foundProjects, ...commands.filter((entry) => matches(entry.label))];
  }, [query, tasks, projects, commands, t, open, navigate]);

  const current = Math.min(active, entries.length - 1);
  const choose = (entry: Entry | undefined) => {
    if (!entry) return;
    onClose();
    entry.run();
  };
  const move = (to: number) => {
    const next = (to + entries.length) % entries.length;
    setActive(next);
    document.getElementById(`${list}-${next}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <Dialog title={t.palette.label} onClose={onClose} className="palette" closable={false}>
      <div className="palette-input">
        <Search {...ICON} />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={list}
          aria-activedescendant={entries[current] && `${list}-${current}`}
          aria-label={t.palette.label}
          placeholder={t.palette.placeholder}
          dir={query ? "auto" : undefined}
          value={query}
          onChange={(event) => (setQuery(event.target.value), setActive(0))}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown") move(current + 1);
            else if (event.key === "ArrowUp") move(current - 1);
            else if (event.key === "Enter") choose(entries[current]);
            else return;
            event.preventDefault();
          }}
        />
      </div>
      <ul id={list} role="listbox" aria-label={t.palette.label}>
        {entries.map((entry, index) => (
          <Fragment key={`${entry.group}${entry.id}`}>
            {entry.group !== entries[index - 1]?.group && <li role="presentation" className="palette-group">{entry.group}</li>}
            <li id={`${list}-${index}`} role="option" aria-selected={index === current} onPointerMove={() => setActive(index)} onClick={() => choose(entry)}>
              <bdi>{entry.label}</bdi>
              {entry.detail}
            </li>
          </Fragment>
        ))}
      </ul>
      {entries.length === 0 && <p className="hint">{t.palette.none}</p>}
    </Dialog>
  );
}
