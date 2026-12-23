import { useMemo, useState, type FormEvent } from "react";
import { bandRows, dayBorder } from "../../../shared/cloth.ts";
import { DYES, LIMITS, MOTIFS, type Dye, type Motif } from "../../../shared/fields.ts";
import type { Project } from "../../../shared/model.ts";
import { freshLook, newProject } from "../actions.ts";
import { useStore, useView } from "../context.tsx";
import { usePrefs } from "../prefs.tsx";
import { Cloth, Swatch } from "./Cloth.tsx";
import { Dialog } from "./ui.tsx";

const PREVIEW = { width: 6, height: 5 };

/** Names a project and chooses what its finished tasks look like in the cloth. */
export function ProjectDialog({ project, onClose, onCreated }: { project?: Project; onClose(): void; onCreated?(id: string): void }) {
  const store = useStore();
  const { projects } = useView(store);
  const { t } = usePrefs();
  const [name, setName] = useState(project?.name ?? "");
  const [look, setLook] = useState<{ dye: Dye; motif: Motif }>(() => project ?? freshLook(projects.filter((other) => !other.deletedAt)));
  const { dye, motif } = look;
  const rows = useMemo(() => [...dayBorder(), ...bandRows({ dye, motif, shift: 0, wide: true }), ...dayBorder()], [dye, motif]);

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    if (project) store.run({ kind: "project", id: project.id, set: { name: name.trim(), dye, motif } });
    else {
      const id = crypto.randomUUID();
      store.run(newProject(id, name.trim(), projects, { dye, motif }));
      onCreated?.(id);
    }
    onClose();
  };

  return (
    <Dialog title={project ? t.project.edit : t.nav.newProject} onClose={onClose} className="project-dialog">
      <form onSubmit={save}>
        <div className="project-preview">
          <Cloth rows={rows} cell={PREVIEW} seed={motif} />
        </div>
        <div className="field">
          <label htmlFor="project-name">{t.project.name}</label>
          <input id="project-name" className="input" autoFocus required maxLength={LIMITS.projectName} dir={name ? "auto" : undefined} value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <fieldset className="field">
          <legend className="field-label">{t.project.dye}</legend>
          <div className="dye-choices">
            {DYES.map((option) => (
              <label key={option} title={t.dyes[option]} style={{ background: `var(--${option})` }}>
                <input type="radio" name="dye" aria-label={t.dyes[option]} checked={dye === option} onChange={() => setLook({ dye: option, motif })} />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="field">
          <legend className="field-label">{t.project.motif}</legend>
          <div className="motif-choices">
            {MOTIFS.map((option) => (
              <label key={option} title={t.motifs[option]}>
                <input type="radio" name="motif" checked={motif === option} onChange={() => setLook({ dye, motif: option })} />
                <Swatch dye={dye} motif={option} cells={24} cell={{ width: 3, height: 3 }} />
                <span>{t.motifs[option]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="actions">
          <button type="button" className="button is-quiet" onClick={onClose}>
            {t.project.cancel}
          </button>
          <button type="submit" className="button" disabled={!name.trim()}>
            {project ? t.project.save : t.project.create}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
