import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { Band, ClothRow } from "../../../shared/cloth.ts";
import { drawCloth, type Cell } from "./drawCloth.ts";

/** An even number, so that the threads of two pieces line up. 1,600 pixels tall. */
const PIECE = 400;
const CELL: Cell = { width: 5, height: 4 };

/**
 * A long cloth. Browsers cannot draw one very tall picture, so it is cut into pieces, and only the
 * pieces near the screen are drawn.
 */
export function ClothView({ rows, seed, describe, onOpen }: { rows: ClothRow[]; seed: string; describe(band: Band): [string, string]; onOpen(band: Band): void }) {
  const pieces = useMemo(() => Array.from({ length: Math.ceil(rows.length / PIECE) }, (_, index) => rows.slice(index * PIECE, (index + 1) * PIECE)), [rows]);
  const [hover, setHover] = useState<{ band: Band; top: number; height: number; x: number } | null>(null);

  const find = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const band = rows[Math.floor((event.clientY - box.top) / CELL.height)]?.band;
    if (!band) return setHover(null);
    const first = rows.findIndex((row) => row.band === band);
    const last = rows.findLastIndex((row) => row.band === band);
    setHover({ band, top: first * CELL.height, height: (last - first + 1) * CELL.height, x: Math.min(Math.max(event.clientX - box.left, 110), Math.max(110, box.width - 110)) });
  };

  const [title, detail] = hover ? describe(hover.band) : ["", ""];
  return (
    <div className="cloth-view" aria-hidden="true" onPointerMove={find} onPointerDown={find} onPointerLeave={() => setHover(null)} onClick={() => hover && onOpen(hover.band)}>
      {pieces.map((piece, index) => (
        <Piece key={index} rows={piece} seed={`${seed}${index}`} />
      ))}
      {hover && (
        <>
          <span className="cloth-hover" style={{ top: hover.top, height: hover.height }} />
          <span className="cloth-tip" style={{ top: hover.top, left: hover.x }}>
            <strong>
              <bdi>{title}</bdi>
            </strong>
            {detail}
          </span>
        </>
      )}
    </div>
  );
}

function Piece({ rows, seed }: { rows: ClothRow[]; seed: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry!.isIntersecting), { rootMargin: "1200px" });
    observer.observe(canvas.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const element = canvas.current!;
    if (!near) {
      element.width = 0;
      return;
    }
    const draw = () => drawCloth(element, rows, element.clientWidth, CELL, seed);
    draw();
    const observer = new ResizeObserver(() => Math.round(element.clientWidth * Math.min(2, devicePixelRatio)) !== element.width && draw());
    observer.observe(element);
    return () => observer.disconnect();
  }, [near, rows, seed]);
  return <canvas ref={canvas} className="cloth" style={{ height: rows.length * CELL.height }} />;
}

const PICTURE = { width: 1200, height: 16_000 };

/** The newest part of the cloth as a PNG, as much of it as fits in one picture. */
export function clothPicture(rows: ClothRow[], seed: string): Promise<Blob | null> {
  const cell = { width: 10, height: 8 };
  const fitting = rows.slice(0, Math.floor(PICTURE.height / cell.height));
  const canvas = document.createElement("canvas");
  drawCloth(canvas, fitting, PICTURE.width, cell, `${seed}0`, 1);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
