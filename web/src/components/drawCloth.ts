import { hash, type Row, type Yarn } from "../../../shared/cloth.ts";

export const YARN_COLORS: Record<Yarn, string> = {
  madder: "#a8152d",
  rust: "#cf5a1e",
  weld: "#f2b01e",
  leaf: "#1f7a55",
  sky: "#74add0",
  indigo: "#24408e",
  rose: "#e77f97",
  walnut: "#6b4430",
  cotton: "#f5f1ea",
  ink: "#1b1326",
};

export interface Cell {
  width: number;
  height: number;
}

const grains = new Map<string, HTMLCanvasElement>();

/** The threads themselves: each row sits half a cell off the one before, with a little light and shadow. */
function grain({ width, height }: Cell, scale: number): HTMLCanvasElement {
  const key = `${width}/${height}/${scale}`;
  const known = grains.get(key);
  if (known) return known;
  const tile = document.createElement("canvas");
  tile.width = width * 2 * scale;
  tile.height = height * 2 * scale;
  const context = tile.getContext("2d")!;
  context.scale(scale, scale);
  for (let row = 0; row < 2; row++) {
    for (let index = -1; index < 3; index++) {
      const x = index * width + (row ? width / 2 : 0);
      const y = row * height;
      context.fillStyle = "rgb(12 4 16 / 26%)";
      context.fillRect(x + width - 0.7, y, 0.7, height);
      context.fillStyle = "rgb(255 255 255 / 13%)";
      context.fillRect(x + 0.4, y + 0.5, width - 1.6, height * 0.32);
      context.fillStyle = "rgb(12 4 16 / 20%)";
      context.fillRect(x, y + height - 0.7, width, 0.7);
    }
  }
  grains.set(key, tile);
  return tile;
}

/** Draws rows of cloth. `seed` keeps the slight unevenness of the dye in place between two drawings. */
export function drawCloth(canvas: HTMLCanvasElement, rows: Row[], width: number, cell: Cell, seed = "", scale = Math.min(2, window.devicePixelRatio || 1)): void {
  const height = rows.length * cell.height;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context || width === 0 || height === 0) return;
  context.scale(scale, scale);

  const columns = Math.ceil(width / cell.width);
  rows.forEach(({ pattern, shift }, index) => {
    const y = index * cell.height;
    const yarn = (column: number) => pattern[(column + shift) % pattern.length]!;
    for (let start = 0; start < columns; ) {
      let end = start + 1;
      while (end < columns && yarn(end) === yarn(start)) end++;
      context.fillStyle = YARN_COLORS[yarn(start)];
      context.fillRect(start * cell.width, y, (end - start) * cell.width, cell.height);
      start = end;
    }
    // Hand-dyed yarn is never quite even.
    const drift = (hash(`${seed}${index}`) % 100) / 100 - 0.5;
    context.fillStyle = drift > 0 ? `rgb(255 255 255 / ${drift * 12}%)` : `rgb(0 0 0 / ${-drift * 16}%)`;
    context.fillRect(0, y, width, cell.height);
  });

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = context.createPattern(grain(cell, scale), "repeat")!;
  context.fillRect(0, 0, canvas.width, canvas.height);
}
