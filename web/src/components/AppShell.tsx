import { CalendarRange, Ellipsis, ListTodo, Plus, Search, Settings, Sun, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import type { Project } from "../../../shared/model.ts";
import { useToday, useStore, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { useTaskParam } from "../routing.ts";
import { SAMPLE } from "../sample.ts";
import { Swatch } from "./Cloth.tsx";
import { ClothIcon, Logo } from "./Logo.tsx";
import { Palette } from "./Palette.tsx";
import { ProjectDialog } from "./ProjectDialog.tsx";
import { QUICK_ADD } from "./QuickAdd.tsx";
import { SyncBadge } from "./SyncBadge.tsx";
import { stepThroughTasks } from "./TaskList.tsx";
import { TaskPanel } from "./TaskPanel.tsx";
import { useToast } from "./Toasts.tsx";
import { Dialog, ICON, IconButton } from "./ui.tsx";

type Overlay = "palette" | "shortcuts" | "project" | "menu" | null;

const PLACES: Record<string, string> = { KeyT: "/app", KeyN: "/app/next", KeyA: "/app/all", KeyC: "/app/cloth" };

function useNarrow(): boolean {
  const query = matchMedia("(max-width: 47.99rem)");
  return useSyncExternalStore((changed) => (query.addEventListener("change", changed), () => query.removeEventListener("change", changed)), () => query.matches);
}

/** The frame around every page of the app: where to go, what is open, and the keyboard. */
export function AppShell({ children }: { children: ReactNode }) {
  const store = useStore();
  const { tasks, byId, projects } = useView(store);
  const { t, f } = usePrefs();
  const [path, navigate] = useLocation();
  const { id: openId, close } = useTaskParam();
  const today = useToday();
  const toast = useToast();
  const narrow = useNarrow();
  const [overlay, setOverlay] = useState<Overlay>(null);
  const afterG = useRef(0);

  const task = openId ? byId.get(openId) : undefined;
  const shownTask = task && !task.deletedAt ? task : undefined;
  const due = tasks.filter((other) => !other.doneAt && !other.deletedAt && !other.parentId && other.due !== null && other.due <= today).length;
  const active = projects.filter((project) => !project.deletedAt && !project.archivedAt);
  const archived = projects.filter((project) => !project.deletedAt && project.archivedAt);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const command = event.ctrlKey || event.metaKey;
      if (command && event.code === "KeyK") {
        event.preventDefault();
        setOverlay((current) => (current === "palette" ? null : "palette"));
        return;
      }
      // A field has its own undo and its own letters, and a dialog is a place of its own.
      if (target.closest("input:not([type=checkbox], [type=radio]), textarea, select, dialog, [popover]")) return;
      if (command && event.code === "KeyZ") {
        event.preventDefault();
        if (event.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if (command || event.altKey) return;
      // By position and not by letter: the shortcuts also work with an Arabic keyboard layout.
      const place = PLACES[event.code];
      if (Date.now() - afterG.current < 1_000 && place) {
        afterG.current = 0;
        navigate(place);
      } else if (event.code === "KeyG") afterG.current = Date.now();
      else if (event.key === "?" || event.key === "؟") setOverlay("shortcuts");
      else if (event.code === "KeyN" && document.getElementById(QUICK_ADD)) document.getElementById(QUICK_ADD)!.focus();
      else if (event.code === "KeyJ" || event.key === "ArrowDown") stepThroughTasks(1);
      else if (event.code === "KeyK" || event.key === "ArrowUp") stepThroughTasks(-1);
      else return;
      event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [store, navigate]);

  const removeSample = () => {
    const at = new Date().toISOString();
    const takeBack = store.run(...[...tasks, ...projects].filter((item) => item.id.startsWith(SAMPLE) && !item.deletedAt).map((item) => ({ kind: "dye" in item ? ("project" as const) : ("task" as const), id: item.id, set: { deletedAt: at } })));
    toast({ text: t.sample.removed, action: { label: t.common.undo, run: takeBack } });
  };
  const hasSample = tasks.some((other) => other.id.startsWith(SAMPLE) && !other.deletedAt);

  const link = (to: string, label: string, icon: ReactNode, count?: number) => (
    <Link href={to} aria-current={path === to ? "page" : undefined} onClick={() => setOverlay(null)}>
      {icon}
      <span>{label}</span>
      {!!count && <span className="nav-count">{f.number(count)}</span>}
    </Link>
  );
  const projectLink = (project: Project) => (
    <Link key={project.id} href={`/app/project/${project.id}`} aria-current={path === `/app/project/${project.id}` ? "page" : undefined} onClick={() => setOverlay(null)}>
      <Swatch dye={project.dye} motif={project.motif} cells={11} />
      <bdi>{project.name}</bdi>
    </Link>
  );
  const projectNav = (
    <nav className="nav-projects" aria-label={t.nav.projects}>
      <h2>{t.nav.projects}</h2>
      {active.map((project) => projectLink(project))}
      <button type="button" onClick={() => setOverlay("project")}>
        <Plus {...ICON} />
        {t.nav.newProject}
      </button>
      {archived.length > 0 && (
        <details>
          <summary>{t.nav.archived}</summary>
          {archived.map((project) => projectLink(project))}
        </details>
      )}
    </nav>
  );

  return (
    <div className="shell" data-panel={!!shownTask || undefined}>
      <a className="skip" href="#main">
        {t.nav.skip}
      </a>
      <header className="sidebar">
        <Link className="sidebar-logo" href="/" title={t.nav.home}>
          <Logo />
        </Link>
        <button type="button" className="search-button" onClick={() => setOverlay("palette")} aria-keyshortcuts="Control+K">
          <Search {...ICON} />
          <span>{t.nav.search}</span>
          <kbd className="kbd">Ctrl K</kbd>
        </button>
        <nav aria-label={t.nav.label}>
          {link("/app", t.nav.today, <Sun {...ICON} />, due)}
          {link("/app/next", t.nav.next, <CalendarRange {...ICON} />)}
          {link("/app/all", t.nav.all, <ListTodo {...ICON} />)}
          {link("/app/cloth", t.nav.cloth, <ClothIcon />)}
        </nav>
        {projectNav}
        <div className="spring" />
        <nav aria-label={t.nav.more}>
          {link("/app/trash", t.nav.trash, <Trash2 {...ICON} />)}
          {link("/app/settings", t.nav.settings, <Settings {...ICON} />)}
        </nav>
        <SyncBadge />
      </header>

      <main id="main" tabIndex={-1} inert={narrow && !!shownTask}>
        {hasSample && (
          <div className="notice">
            <p>{t.sample.notice}</p>
            <button type="button" className="text-button" onClick={removeSample}>
              {t.sample.remove}
            </button>
          </div>
        )}
        {children}
      </main>

      {shownTask && <TaskPanel key={shownTask.id} task={shownTask} onClose={close} />}

      <nav className="tab-bar" aria-label={t.nav.label} inert={!!shownTask}>
        {link("/app", t.nav.today, <Sun {...ICON} size={22} />)}
        {link("/app/next", t.nav.next, <CalendarRange {...ICON} size={22} />)}
        {link("/app/all", t.nav.all, <ListTodo {...ICON} size={22} />)}
        {link("/app/cloth", t.nav.cloth, <ClothIcon size={22} />)}
        <button type="button" aria-expanded={overlay === "menu"} onClick={() => setOverlay("menu")}>
          <Ellipsis {...ICON} size={22} />
          <span>{t.nav.more}</span>
        </button>
      </nav>

      {overlay === "palette" && <Palette onClose={() => setOverlay(null)} onNewProject={() => setOverlay("project")} onShortcuts={() => setOverlay("shortcuts")} />}
      {overlay === "project" && <ProjectDialog onClose={() => setOverlay(null)} onCreated={(id) => navigate(`/app/project/${id}`)} />}
      {overlay === "shortcuts" && (
        <Dialog title={t.shortcuts.title} onClose={() => setOverlay(null)}>
          <dl className="shortcuts">
            {t.shortcuts.list.map(([keys, action]) => (
              <div key={keys}>
                <dt>
                  <kbd className="kbd">{keys}</kbd>
                </dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      )}
      {overlay === "menu" && (
        <Dialog title={t.nav.menu} onClose={() => setOverlay(null)} className="sheet" closable={false}>
          <IconButton className="sheet-close" label={t.panel.close} onClick={() => setOverlay(null)}>
            <X {...ICON} />
          </IconButton>
          <button type="button" className="search-button" onClick={() => setOverlay("palette")}>
            <Search {...ICON} />
            <span>{t.nav.search}</span>
          </button>
          {projectNav}
          <nav aria-label={t.nav.more}>
            {link("/app/trash", t.nav.trash, <Trash2 {...ICON} />)}
            {link("/app/settings", t.nav.settings, <Settings {...ICON} />)}
          </nav>
          <SyncBadge />
        </Dialog>
      )}
    </div>
  );
}
