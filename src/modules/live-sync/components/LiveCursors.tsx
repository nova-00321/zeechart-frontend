import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useAppStore } from '../../../shared/store/app-store';
import { placeOf } from '../lib/cursor-anchors';
import { liveCursors, type LiveCursor } from '../lib/live-cursors';
import { colorOf } from '../lib/member-color';

// The others' pointers over the board, each with its owner's name, in the color of their chip in
// "Here" (LiveMembers). Each is shown over what it is over on its owner's screen (cursor-anchors.ts:
// the same day and row of the chart, the same task, the same card), worked out again every frame
// while anything may move, so it stays there while this screen scrolls or zooms. Hidden when that
// is scrolled out of view here; at the same place of the board area when it can't be found. Purely
// visual: it never takes a click (pointer-events: none).
//
// React renders only who has a pointer here; one loop places them, reading where they are straight
// from liveCursors (#66: a render and a new loop for every move cost about 20 a second per person).
// The loop rests once nothing has moved for a moment, and starts again when something may move a
// pointer: a move from the server, a scroll, the pointer or keys here, a resize, or the store
// (zoom, tasks, events).

/** Frames without any pointer moving before the loop rests (about half a second). */
const IDLE_FRAMES = 30;
/** What may move a pointer on this screen. */
const WAKE_EVENTS = ['wheel', 'scroll', 'pointerdown', 'pointermove', 'pointerup', 'keydown'];

/** Where a cursor goes in the layer (pixels from its top left), or null: hidden. */
function positionOf(cursor: LiveCursor, layer: DOMRect): { x: number; y: number } | null {
  const placed = cursor.at ? placeOf(cursor.at) : null;
  if (placed === 'away') return null;
  if (placed) return { x: placed.x - layer.left, y: placed.y - layer.top };
  return { x: cursor.x * layer.width, y: cursor.y * layer.height };
}

export default function LiveCursors() {
  const owners = useSyncExternalStore(liveCursors.subscribe, liveCursors.owners);
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    if (owners.length === 0 || !layer) return;
    // What each pointer was last drawn with: only a change is written to the page.
    const drawn = new Map<string, string>();
    let frame = 0;
    let still = 0;
    const draw = () => {
      frame = 0;
      const box = layer.getBoundingClientRect();
      let moved = false;
      for (const cursor of liveCursors.get()) {
        const node = layer.querySelector<HTMLElement>(`[data-live-cursor-id="${cursor.id}"]`);
        if (!node) continue;
        const at = positionOf(cursor, box);
        const style = at ? `translate(${at.x}px, ${at.y}px)` : 'hidden';
        if (drawn.get(cursor.id) === style) continue;
        drawn.set(cursor.id, style);
        moved = true;
        node.style.visibility = at ? 'visible' : 'hidden';
        if (at) node.style.transform = style;
      }
      still = moved ? 0 : still + 1;
      if (still < IDLE_FRAMES) frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      still = 0;
      if (!frame) frame = requestAnimationFrame(draw);
    };
    wake();
    const stopCursors = liveCursors.subscribe(wake);
    const stopStore = useAppStore.subscribe(wake);
    const resized = new ResizeObserver(wake);
    resized.observe(layer);
    window.addEventListener('resize', wake);
    for (const type of WAKE_EVENTS) {
      window.addEventListener(type, wake, { capture: true, passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      stopCursors();
      stopStore();
      resized.disconnect();
      window.removeEventListener('resize', wake);
      for (const type of WAKE_EVENTS) window.removeEventListener(type, wake, { capture: true });
    };
  }, [owners]);

  if (owners.length === 0) return null;
  return (
    <div
      ref={layerRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-40 overflow-hidden"
    >
      {owners.map((cursor) => {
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
