import { useEffect, useRef, useSyncExternalStore } from 'react';
import { placeOf } from './cursor-anchors';
import { liveCursors, type LiveCursor } from './live-cursors';
import { colorOf } from './member-color';

// The others' pointers over the board, each with its owner's name, in the color of their chip in
// "Here" (LiveMembers). Each is shown over what it is over on its owner's screen (cursor-anchors.ts:
// the same day and row of the chart, the same task, the same card), worked out again every frame,
// so it stays there while this screen scrolls or zooms. Hidden when that is scrolled out of view
// here; at the same place of the board area when it can't be found. Purely visual: it never takes
// a click (pointer-events: none).

/** Where a cursor goes in the layer (pixels from its top left), or null: hidden. */
function positionOf(cursor: LiveCursor, layer: DOMRect): { x: number; y: number } | null {
  const placed = cursor.at ? placeOf(cursor.at) : null;
  if (placed === 'away') return null;
  if (placed) return { x: placed.x - layer.left, y: placed.y - layer.top };
  return { x: cursor.x * layer.width, y: cursor.y * layer.height };
}

export default function LiveCursors() {
  const cursors = useSyncExternalStore(liveCursors.subscribe, liveCursors.get);
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (cursors.length === 0) return;
    let frame = 0;
    const draw = () => {
      const layer = layerRef.current;
      if (layer) {
        const box = layer.getBoundingClientRect();
        for (const cursor of cursors) {
          const node = layer.querySelector<HTMLElement>(`[data-live-cursor-id="${cursor.id}"]`);
          if (!node) continue;
          const at = positionOf(cursor, box);
          node.style.visibility = at ? 'visible' : 'hidden';
          if (at) node.style.transform = `translate(${at.x}px, ${at.y}px)`;
        }
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [cursors]);

  if (cursors.length === 0) return null;
  return (
    <div
      ref={layerRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
    >
      {cursors.map((cursor) => {
        const color = colorOf(cursor.userId);
        return (
          <div
            key={cursor.id}
            data-live-cursor={cursor.name}
            data-live-cursor-id={cursor.id}
            className="invisible absolute top-0 left-0 transition-transform duration-75 ease-linear"
          >
            <svg viewBox="0 0 16 16" className="size-4 drop-shadow-sm" style={{ color }}>
              <path
                d="M1.5 1.5l12 5.2-5.1 1.6-1.7 5.2z"
                fill="currentColor"
                stroke="white"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
            <span
              className="absolute top-3.5 left-3 max-w-40 truncate rounded-full px-2 py-0.5 text-caption font-semibold whitespace-nowrap text-white shadow-sm"
              style={{ backgroundColor: color }}
            >
              {cursor.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
