import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { bandRows, patternWidth, type Row } from "../../../shared/cloth.ts";
import type { Dye, Motif } from "../../../shared/fields.ts";
import { drawCloth, type Cell } from "./drawCloth.ts";

const CELL: Cell = { width: 5, height: 4 };

interface ClothProps {
  rows: Row[];
  cell?: Cell;
  seed?: string;
  className?: string;
}

/** A piece of cloth as wide as its container. A picture only: whoever uses it says in words what it shows. */
export const Cloth = memo(function Cloth({ rows, cell = CELL, seed = "", className }: ClothProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const element = canvas.current!;
    let drawn = false;
    const draw = () => {
      drawn = true;
      drawCloth(element, rows, element.clientWidth, cell, seed);
    };
    // Cloth on the screen is there from the first frame. What is further down waits until someone comes near it.
    if (element.getBoundingClientRect().top < innerHeight) draw();
    const arrival = new IntersectionObserver((entries) => !drawn && entries.some((entry) => entry.isIntersecting) && draw(), { rootMargin: "50%" });
    arrival.observe(element);
    const resize = new ResizeObserver(() => drawn && Math.round(element.clientWidth * Math.min(2, devicePixelRatio)) !== element.width && draw());
    resize.observe(element);
    return () => {
      arrival.disconnect();
      resize.disconnect();
    };
  }, [rows, cell, seed]);
  return <canvas ref={canvas} className={className ? `cloth ${className}` : "cloth"} style={{ height: rows.length * cell.height }} aria-hidden="true" />;
});

const SWATCH: Cell = { width: 2, height: 2 };

/** The pattern of a project, small enough to stand next to its name. */
export const Swatch = memo(function Swatch({ dye, motif, cells = 16, cell = SWATCH }: { dye: Dye; motif: Motif; cells?: number; cell?: Cell }) {
  const rows = useMemo(() => {
    // The middle of the pattern belongs in the middle of the swatch.
    const shift = Math.max(0, Math.round((patternWidth(motif) - cells) / 2));
    const pattern = bandRows({ dye, motif, shift, wide: false }).slice(1, -1);
    return [...pattern, ...pattern].slice(0, 10);
  }, [dye, motif, cells]);
  return (
    <span className="swatch" style={{ inlineSize: cells * cell.width, blockSize: 10 * cell.height }}>
      <Cloth rows={rows} cell={cell} seed={motif} />
    </span>
  );
});
