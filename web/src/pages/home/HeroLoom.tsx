import { Check } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { completeTask, momentOf } from "../../../../shared/actions.ts";
import { clothRows, weave } from "../../../../shared/cloth.ts";
import { addDays } from "../../../../shared/dates.ts";
import type { Task } from "../../../../shared/model.ts";
import { Cloth } from "../../components/Cloth.tsx";
import { Loom } from "../../components/Loom.tsx";
import { useView } from "../../context.tsx";
import { home } from "../../i18n/home.ts";
import { usePrefs } from "../../prefs.tsx";
import { SAMPLE, sampleDone, sampleOpen, sampleProjects } from "../../sample.ts";
import { MemoryStorage } from "../../store/storage.ts";
import { Store } from "../../store/store.ts";

const CELL = { width: 8, height: 7 };
const SHOWN = 4;
const THREAD_MS = 200;

/** The app itself, small: a real store in memory, with tasks that can be finished. */
export function HeroLoom() {
  const { lang } = usePrefs();
  const [round, setRound] = useState(0);
  return <Weaving key={`${lang}${round}`} onAgain={() => setRound(round + 1)} />;
}

function Weaving({ onAgain }: { onAgain(): void }) {
  const { lang, t } = usePrefs();
  const copy = home[lang];
  const [{ store, before }] = useState(() => {
    const { today } = momentOf();
    const memory = new Store(new MemoryStorage());
    memory.run(...sampleProjects(lang), ...sampleDone(lang, addDays(today, -1), 12), ...sampleOpen(lang, today));
    return { store: memory, before: new Set(memory.view.tasks.filter((task) => task.doneAt).map((task) => task.id)) };
  });
  const { tasks, projects } = useView(store);
  const [leaving, setLeaving] = useState<string | null>(null);

  const bands = useMemo(() => weave(tasks, projects), [tasks, projects]);
  const old = useMemo(() => clothRows(bands.filter((band) => before.has(band.taskId))).slice(0, 170), [bands, before]);
  const fresh = bands.filter((band) => !before.has(band.taskId)).reverse();
  const open = tasks.filter((task) => !task.doneAt && !task.parentId && !task.id.includes("-r") && task.waitsFor.every((id) => store.view.byId.get(id)?.doneAt));
  const dyeOf = (task: Task) => projects.find((project) => project.id === task.projectId)?.dye ?? "walnut";

  const finish = (task: Task) => {
    if (leaving) return;
    setLeaving(task.id);
    setTimeout(() => {
      store.run(...completeTask(task, store.view.tasks, momentOf()));
      setLeaving(null);
    }, THREAD_MS);
  };

  return (
    <div className="hero-loom" role="group" aria-label={copy.loom.label}>
      <ul>
        {open.slice(0, SHOWN).map((task) => (
          <li key={task.id} data-leaving={leaving === task.id || undefined} style={{ "--dye": `var(--${dyeOf(task)})` } as CSSProperties}>
            <button type="button" aria-label={t.task.complete(task.title)} onClick={() => finish(task)}>
              <span className="hero-check">
                <Check size={18} strokeWidth={3} aria-hidden="true" />
              </span>
              <bdi>{task.title}</bdi>
            </button>
          </li>
        ))}
        {open.length === 0 && (
          <li className="hero-done">
            <span>{copy.loom.empty}</span>
            <button type="button" className="text-button" onClick={onAgain}>
              {copy.loom.again}
            </button>
          </li>
        )}
      </ul>
      <Loom bands={fresh} cell={CELL} />
      <Cloth rows={old} cell={CELL} seed={SAMPLE} />
    </div>
  );
}
