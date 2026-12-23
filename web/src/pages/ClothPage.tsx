import { ImageDown, List, Rows3 } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "wouter";
import { bandRows, clothRows, weave, type Band } from "../../../shared/cloth.ts";
import { addDays, weekdayOf, type Day } from "../../../shared/dates.ts";
import type { Dye, Motif } from "../../../shared/fields.ts";
import { Cloth, Swatch } from "../components/Cloth.tsx";
import { clothPicture, ClothView } from "../components/ClothView.tsx";
import { Page } from "../components/Page.tsx";
import { ICON, Segments } from "../components/ui.tsx";
import { useStore, useToday, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { useTaskParam } from "../routing.ts";
import { download } from "../transfer.ts";

const RANGES = { month: 28, quarter: 84, all: Infinity };
type Range = keyof typeof RANGES;

/** Everything that was finished, as one piece of cloth, with the plain numbers next to it. */
export function ClothPage() {
  const { tasks, projects, settings, byId } = useView(useStore());
  const today = useToday();
  const { t, f } = usePrefs();
  const { open } = useTaskParam();
  const [params, setParams] = useSearchParams();
  const [asList, setAsList] = useState(false);
  const range = (Object.hasOwn(RANGES, params.get("range") ?? "") ? params.get("range") : "quarter") as Range;
  const projectId = params.get("project") ?? "";
  const set = (name: string, value: string) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    }, { replace: true });

  const live = useMemo(() => projects.filter((project) => !project.deletedAt), [projects]);
  const everything = useMemo(() => weave(tasks, live), [tasks, live]);
  const bands = useMemo(() => {
    const from = RANGES[range] === Infinity ? "" : addDays(today, 1 - RANGES[range]);
    return everything.filter((band) => band.day >= from && (!projectId || band.projectId === projectId));
  }, [everything, range, projectId, today]);
  const rows = useMemo(() => clothRows(bands), [bands]);

  const nameOf = (id: string | null) => live.find((project) => project.id === id)?.name ?? t.cloth.noProject;
  const describe = (band: Band): [string, string] => [band.title, `${nameOf(band.projectId)}, ${f.longDay(band.day)}`];
  const days = new Set(bands.map((band) => band.day)).size;
  const byWeekday = Array.from({ length: 7 }, (_, index) => (settings.weekStart + index) % 7).map((weekday) => ({ weekday, count: bands.filter((band) => weekdayOf(band.day) === weekday).length }));
  const best = byWeekday.toSorted((a, b) => b.count - a.count)[0]!;
  const byProject = [...Map.groupBy(bands, (band) => band.projectId)].map(([id, group]) => ({ id, name: nameOf(id), count: group.length, dye: group[0]!.dye, motif: group[0]!.motif })).sort((a, b) => b.count - a.count);

  if (everything.length === 0) {
    return (
      <Page title={t.cloth.title}>
        <div className="empty is-loom">
          <div className="warp" aria-hidden="true" />
          <h2>{t.cloth.empty}</h2>
          <p>{t.cloth.emptyHint}</p>
        </div>
      </Page>
    );
  }
  return (
    <Page
      wide
      title={t.cloth.title}
      detail={`${t.cloth.summary(f.count(bands.length, t.count.tasks), f.count(days, t.count.days))}${bands.length >= 10 ? ` ${t.cloth.best(f.weekday(best.weekday))}` : ""}`}
      actions={
        <>
          <button type="button" className="button is-quiet is-small" aria-pressed={asList} onClick={() => setAsList(!asList)}>
            {asList ? <Rows3 {...ICON} size={16} /> : <List {...ICON} size={16} />}
            {asList ? t.cloth.asCloth : t.cloth.asList}
          </button>
          <button type="button" className="button is-quiet is-small" disabled={rows.length === 0} onClick={async () => download(`nawl-${today}.png`, (await clothPicture(rows, "cloth"))!)}>
            <ImageDown {...ICON} size={16} />
            {t.cloth.save}
          </button>
        </>
      }
    >
      <div className="filters">
        <Segments label={t.cloth.range} value={range} onChange={(value) => set("range", value === "quarter" ? "" : value)} options={(Object.keys(RANGES) as Range[]).map((value) => ({ value, label: t.cloth.ranges[value] }))} />
        <select className="input is-small" aria-label={t.cloth.project} value={projectId} onChange={(event) => set("project", event.target.value)}>
          <option value="">{t.cloth.allProjects}</option>
          {live.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>
      <div className="cloth-page">
        <div>
          {bands.length === 0 ? (
            <div className="empty is-loom">
              <div className="warp" aria-hidden="true" />
              <h2>{t.cloth.empty}</h2>
            </div>
          ) : asList ? (
            <BandList bands={bands} nameOf={nameOf} timeOf={(band) => f.timeOf(byId.get(band.taskId)!.doneAt!)} onOpen={(band) => open(band.taskId)} />
          ) : (
            <>
              <div className="warp" aria-hidden="true" />
              <p className="hidden">{t.cloth.summary(f.count(bands.length, t.count.tasks), f.count(days, t.count.days))}</p>
              <ClothView rows={rows} seed="cloth" describe={describe} onOpen={(band) => open(band.taskId)} />
              <div className="warp is-fringe" aria-hidden="true" />
            </>
          )}
        </div>
        {bands.length > 0 && (
          <div className="cloth-facts">
            <section>
              <h2>{t.cloth.byProject}</h2>
              <ul className="woven-bars">
                {byProject.map((project) => (
                  <WovenBar key={project.id} {...project} share={project.count / byProject[0]!.count} value={f.number(project.count)} />
                ))}
              </ul>
            </section>
            <section>
              <h2>{t.cloth.byWeekday}</h2>
              <ul className="bars">
                {byWeekday.map(({ weekday, count }) => (
                  <li key={weekday}>
                    <span>{f.weekday(weekday)}</span>
                    <span className="bar" style={{ inlineSize: `${(count / Math.max(1, best.count)) * 100}%` }} />
                    <span>{f.number(count)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h2>{t.cloth.read}</h2>
              <p>{t.cloth.readText}</p>
            </section>
          </div>
        )}
      </div>
    </Page>
  );
}

const BAR = { width: 2, height: 2 };

function WovenBar({ name, dye, motif, share, value }: { name: string; dye: Dye; motif: Motif; share: number; value: string }) {
  const rows = useMemo(() => {
    const pattern = bandRows({ dye, motif, shift: 0, wide: false }).slice(1, -1);
    return [...pattern, ...pattern].slice(0, 10);
  }, [dye, motif]);
  return (
    <li>
      <bdi>{name}</bdi>
      <span className="woven-bar">
        <span style={{ inlineSize: `${share * 100}%` }}>
          <Cloth rows={rows} cell={BAR} seed={name} />
        </span>
        <span>{value}</span>
      </span>
    </li>
  );
}

/** The same bands in words, for anyone who cannot or does not want to read cloth. */
function BandList({ bands, nameOf, timeOf, onOpen }: { bands: Band[]; nameOf(id: string | null): string; timeOf(band: Band): string; onOpen(band: Band): void }) {
  const { f } = usePrefs();
  const days = [...Map.groupBy(bands.toReversed(), (band): Day => band.day)];
  return (
    <div className="band-list">
      {days.map(([day, group]) => (
        <section key={day}>
          <h2>{f.longDay(day)}</h2>
          <ul>
            {group.map((band) => (
              <li key={band.taskId}>
                <Swatch dye={band.dye} motif={band.motif} />
                <button type="button" onClick={() => onOpen(band)}>
                  <bdi>{band.title}</bdi>
                </button>
                <span className="hint">
                  <bdi>{nameOf(band.projectId)}</bdi>, {timeOf(band)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
