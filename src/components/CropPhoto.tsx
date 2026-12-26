import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import type { Photo } from "../lib/photo";
import type { Corners, Point } from "../lib/straighten";

const NAMES = ["Ecke oben links", "Ecke oben rechts", "Ecke unten rechts", "Ecke unten links"];
const STEP = 0.005;
const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
};

const within = (n: number) => Math.min(1, Math.max(0, n));
/** Corners may not cross: each one has to turn the same way around the page. */
const fits = (c: Corners) =>
  c.every((a, i) => {
    const b = c[(i + 1) % 4];
    const d = c[(i + 2) % 4];
    return (b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x) > 0.002;
  });

type Props = { photo: Photo; corners: Corners; onChange: (corners: Corners) => void };

/** The photo with four corners to drag. The arrow keys move them too. */
export function CropPhoto({ photo, corners, onChange }: Props) {
  const { width, height } = photo;

  const move = (i: number, to: Point) => {
    const next = corners.map((c, j) => (j === i ? { x: within(to.x), y: within(to.y) } : c)) as Corners;
    if (fits(next)) onChange(next);
  };
  const drag = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.parentElement!.getBoundingClientRect();
    move(i, { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height });
  };
  const nudge = (i: number) => (e: KeyboardEvent) => {
    const by = ARROWS[e.key];
    if (!by) return;
    e.preventDefault();
    const fast = e.shiftKey ? 5 : 1;
    move(i, { x: corners[i].x + by.x * fast, y: corners[i].y + by.y * fast });
  };

  return (
    <div className="crop">
      <div className="crop-photo" style={{ "--ratio": width / height } as CSSProperties}>
        <img src={photo.url} alt="Dein Foto" draggable={false} />
        <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={corners.map((c) => `${c.x},${c.y}`).join(" ")} />
        </svg>
        {corners.map((c, i) => (
          <button
            key={NAMES[i]}
            type="button"
            className="corner"
            aria-label={`${NAMES[i]}, mit den Pfeiltasten verschieben`}
            style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={drag(i)}
            onKeyDown={nudge(i)}
          />
        ))}
      </div>
    </div>
  );
}
