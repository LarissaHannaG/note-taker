import { useEffect, useRef } from "react";
import type { Photo } from "../lib/photo";

type Props = {
  photos: Photo[];
  current: number;
  onOpen: (index: number) => void;
  onMoveEarlier: () => void;
  onRemove: () => void;
};

/** The pages of a piece in order: go through them, move the open one or take it out. A single photo can only be removed. */
export function Pages({ photos, current, onOpen, onMoveEarlier, onRemove }: Props) {
  const list = useRef<HTMLOListElement>(null);
  // With many pages, keep the open one in sight.
  useEffect(() => {
    // In braces, because newer browsers return a promise here and React would take it for a clean-up function.
    list.current?.children[current]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current]);

  if (photos.length === 1) {
    return (
      <div className="pages page-tools">
        <button type="button" onClick={onRemove}>Foto entfernen</button>
      </div>
    );
  }
  return (
    <div className="pages">
      <ol ref={list}>
        {photos.map((photo, i) => (
          <li key={photo.url}>
            <button type="button" className="thumb" aria-label={`Seite ${i + 1}`} aria-current={i === current ? "page" : undefined} onClick={() => onOpen(i)}>
              <img src={photo.url} alt="" />
              <span>{i + 1}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="page-tools">
        <button type="button" aria-label="Vorherige Seite" disabled={current === 0} onClick={() => onOpen(current - 1)}>←</button>
        <button type="button" aria-label="Nächste Seite" disabled={current === photos.length - 1} onClick={() => onOpen(current + 1)}>→</button>
      </div>
      <div className="page-tools page-edit">
        <button type="button" disabled={current === 0} onClick={onMoveEarlier}>Nach vorne</button>
        <button type="button" onClick={onRemove}>Entfernen</button>
      </div>
    </div>
  );
}
