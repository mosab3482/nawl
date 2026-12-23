import type { Day } from "./dates.ts";
import type { Dye, Motif } from "./fields.ts";
import type { Project, Task } from "./model.ts";

/** One finished task, as a band of the cloth. */
export interface Band {
  taskId: string;
  title: string;
  projectId: string | null;
  day: Day;
  dye: Dye;
  motif: Motif;
  /** Where the pattern starts, so that two tasks of one project do not look stamped. */
  shift: number;
  /** An hour or more weaves the pattern twice, mirrored. */
  wide: boolean;
}

export type Yarn = Dye | "cotton" | "ink";

/** Each dye with the two yarns it is woven with: the ground, and the accent. */
export const YARNS: Record<Dye, { ground: Yarn; accent: Yarn }> = {
  madder: { ground: "cotton", accent: "weld" },
  rust: { ground: "ink", accent: "cotton" },
  weld: { ground: "ink", accent: "cotton" },
  leaf: { ground: "cotton", accent: "ink" },
  sky: { ground: "indigo", accent: "cotton" },
  indigo: { ground: "cotton", accent: "madder" },
  rose: { ground: "madder", accent: "cotton" },
  walnut: { ground: "cotton", accent: "ink" },
};

/** # is the dye, o the accent, and a dot the ground. */
const DRAFTS: Record<Motif, string> = {
  eye: `
.......##.......
.....######.....
...####oo####...
.####oo##oo####.
####oo####oo####
.####oo##oo####.
...####oo####...
.....######.....
.......##.......`,
  teeth: `
.....##.....
....####....
...######...
..########..
.####oo####.
####oooo####`,
  waves: `
##........##
####....####
.####..####.
...######...
o....##....o
ooo......ooo
.oooo..oooo.`,
  glass: `
############....
.##########..oo.
..########..oooo
...######..ooooo
..########..oooo
.##########..oo.
############....`,
  steps: `
####........
######......
..######....
....######..
......######
........####`,
  grain: `
##..oo..
##..oo..
..##..oo
..##..oo
##..oo..
##..oo..`,
  comb: `
################
################
##..##..##..##..
##..##..##..##..
################
..##..##..##..##
..##..##..##..##
################`,
  star: `
.......##.......
...#...##...#...
...##.####.##...
....###oo###....
.#####oooo#####.
....###oo###....
...##.####.##...
...#...##...#...
.......##.......`,
  fish: `
##....##....
.##....##...
..##....##..
...##....##.
..##....##..
.##....##...
##....##....`,
};

const PATTERNS = Object.fromEntries(
  Object.entries(DRAFTS).map(([name, draft]) => [name, draft.trim().split("\n")]),
) as Record<Motif, string[]>;

export function hash(text: string): number {
  let value = 2166136261;
  for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  return value >>> 0;
}

export function patternWidth(motif: Motif): number {
  return PATTERNS[motif][0]!.length;
}

/**
 * The cloth depends only on the finished tasks and their projects. Two devices that hold the same
 * tasks always draw the same cloth, whatever order the changes reached them in.
 */
export function weave(tasks: Iterable<Task>, projects: Iterable<Project>): Band[] {
  const byId = new Map([...projects].map((project) => [project.id, project]));
  return [...tasks]
    .filter((task) => task.doneAt && task.doneOn && !task.deletedAt && !task.parentId)
    .sort((a, b) => {
      const left = `${a.doneOn} ${a.doneAt} ${a.id}`;
      return left < `${b.doneOn} ${b.doneAt} ${b.id}` ? -1 : 1;
    })
    .map((task) => {
      const project = task.projectId ? byId.get(task.projectId) : undefined;
      const motif = project?.motif ?? "comb";
      return {
        taskId: task.id,
        title: task.title,
        projectId: project ? project.id : null,
        day: task.doneOn!,
        dye: project?.dye ?? "walnut",
        motif,
        shift: (hash(task.id) % (patternWidth(motif) / 2)) * 2,
        wide: (task.estimate ?? 0) >= 60,
      };
    });
}

/** One horizontal line of the cloth: a pattern that repeats across its width. */
export interface Row {
  pattern: Yarn[];
  shift: number;
}

const solid = (yarn: Yarn): Row => ({ pattern: [yarn], shift: 0 });

export function bandRows({ dye, motif, shift, wide }: Pick<Band, "dye" | "motif" | "shift" | "wide">): Row[] {
  const { ground, accent } = YARNS[dye];
  const yarn = (cell: string): Yarn => (cell === "#" ? dye : cell === "o" ? accent : ground);
  const lines = PATTERNS[motif].map((line): Row => ({ pattern: Array.from(line, yarn), shift }));
  const mirrored = lines.toReversed().map((row) => ({ ...row, shift: shift + 4 }));
  return [solid(accent), solid(ground), ...lines, ...(wide ? [solid(ground), ...mirrored] : []), solid(ground)];
}

/** The plain border between two days. */
export function dayBorder(): Row[] {
  const checks = (shift: number): Row => ({ pattern: ["ink", "ink", "cotton", "cotton"], shift });
  return [solid("ink"), checks(0), checks(2), solid("ink")];
}

export interface ClothRow extends Row {
  /** The band this line belongs to, or null in a border. */
  band: Band | null;
}

/** The whole cloth from top to bottom, newest band first: on an upright loom, cloth grows upwards. */
export function clothRows(bands: Band[]): ClothRow[] {
  const rows: ClothRow[] = [];
  let day: Day | null = null;
  for (const band of bands.toReversed()) {
    if (day !== null && day !== band.day) rows.push(...dayBorder().map((row) => ({ ...row, band: null })));
    day = band.day;
    rows.push(...bandRows(band).map((row) => ({ ...row, band })));
  }
  return rows;
}
