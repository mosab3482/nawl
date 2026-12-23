import { useMemo, useState } from "react";
import { bandRows, type Band } from "../../../shared/cloth.ts";
import { usePrefs } from "../prefs.tsx";
import { Cloth } from "./Cloth.tsx";
import type { Cell } from "./drawCloth.ts";

interface LoomProps {
  /** Newest first: on an upright loom, cloth grows upwards. */
  bands: Band[];
  cell?: Cell;
  /** With this, each band has its title next to it, and pressing it opens the task again. */
  onReopen?: (id: string) => void;
}

/** A piece of cloth with bare threads above it, waiting for the next task. */
export function Loom({ bands, cell, onReopen }: LoomProps) {
  const { t } = usePrefs();
  // Bands that were there when the page opened are simply there. Only a new one is woven in.
  const [first] = useState(() => new Set(bands.map((band) => band.taskId)));
  return (
    <section className="loom">
      <h2 className="hidden">{t.today.woven}</h2>
      <div className="warp" aria-hidden="true" />
      {bands.length > 0 && (
        <ul aria-label={t.today.woven}>
          {bands.map((band) => (
            <LoomBand key={band.taskId} band={band} cell={cell} fresh={!first.has(band.taskId)} onReopen={onReopen} />
          ))}
        </ul>
      )}
    </section>
  );
}

function LoomBand({ band, cell, fresh, onReopen }: { band: Band; cell: Cell | undefined; fresh: boolean; onReopen: ((id: string) => void) | undefined }) {
  const { t } = usePrefs();
  const { dye, motif, shift, wide } = band;
  const rows = useMemo(() => bandRows({ dye, motif, shift, wide }), [dye, motif, shift, wide]);
  return (
    <li data-fresh={fresh || undefined}>
      <Cloth rows={rows} cell={cell} seed={band.taskId} />
      {onReopen ? (
        <button type="button" onClick={() => onReopen(band.taskId)} title={t.task.reopen(band.title)} aria-label={t.task.reopen(band.title)}>
          <bdi>{band.title}</bdi>
        </button>
      ) : (
        <span className="hidden">{band.title}</span>
      )}
    </li>
  );
}
