import { CalendarDays, Clock, Flag, Hourglass, Repeat, Tag } from "lucide-react";
import { useState } from "react";
import { QuickAdd } from "../../components/QuickAdd.tsx";
import { Swatch } from "../../components/Cloth.tsx";
import { SMALL_ICON } from "../../components/ui.tsx";
import { StoreContext, useToday, useView } from "../../context.tsx";
import { home } from "../../i18n/home.ts";
import { usePrefs } from "../../prefs.tsx";
import { sampleProjects } from "../../sample.ts";
import { MemoryStorage } from "../../store/storage.ts";
import { Store } from "../../store/store.ts";

/** The real quick add, with a list of its own to add to. */
export function Playground() {
  const { lang, t, f } = usePrefs();
  const copy = home[lang].write;
  const today = useToday();
  const [store] = useState(() => {
    const memory = new Store(new MemoryStorage());
    memory.run(...sampleProjects(lang));
    return memory;
  });
  const [example, setExample] = useState({ text: copy.examples[1]!, count: 0 });
  const { tasks, projects } = useView(store);
  return (
    <StoreContext value={store}>
      <div className="playground light">
        <QuickAdd key={`${lang}${example.count}`} id="try-add" initial={example.text} />
        <p className="examples">
          <span>{copy.try}</span>
          {copy.examples.map((text) => (
            <button key={text} type="button" onClick={() => setExample({ text, count: example.count + 1 })}>
              <bdi>{text}</bdi>
            </button>
          ))}
        </p>
        {tasks.length > 0 && (
          <ul aria-label={copy.list} className="playground-list">
            {tasks.toReversed().slice(0, 4).map((task) => {
              const project = projects.find((other) => other.id === task.projectId);
              return (
                <li key={task.id}>
                  <strong>
                    <bdi>{task.title}</bdi>
                  </strong>
                  <span className="task-meta">
                    {task.priority > 0 && <span><Flag {...SMALL_ICON} />{task.priority === 2 ? t.task.urgent : t.task.high}</span>}
                    {task.due && <span><CalendarDays {...SMALL_ICON} />{f.dayName(task.due, today)}</span>}
                    {task.time && <span><Clock {...SMALL_ICON} />{f.time(task.time)}</span>}
                    {task.estimate && <span><Hourglass {...SMALL_ICON} />{f.minutes(task.estimate)}</span>}
                    {task.repeat && <span><Repeat {...SMALL_ICON} />{f.repeat(task.repeat)}</span>}
                    {task.tags.map((tag) => <span key={tag}><Tag {...SMALL_ICON} /><bdi>{tag}</bdi></span>)}
                    {project && <span><Swatch dye={project.dye} motif={project.motif} /><bdi>{project.name}</bdi></span>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </StoreContext>
  );
}
