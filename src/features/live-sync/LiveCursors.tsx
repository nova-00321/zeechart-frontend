import { useSyncExternalStore } from 'react';
import { liveCursors } from './live-cursors';
import { colorOf } from './member-color';

// The others' pointers over the board, each with its owner's name, in the color of their chip in
// "Here" (LiveMembers). Positions are fractions of the board area (the element marked
// data-live-cursor-area, which this layer covers), so a smaller or larger screen shows them in the
// same place of the layout. Purely visual: it never takes a click (pointer-events: none).

export default function LiveCursors() {
  const cursors = useSyncExternalStore(liveCursors.subscribe, liveCursors.get);
  if (cursors.length === 0) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-40 overflow-hidden">
      {cursors.map((cursor) => {
        const color = colorOf(cursor.userId);
        return (
          <div
            key={cursor.id}
            data-live-cursor={cursor.name}
            className="absolute top-0 left-0 transition-[left,top] duration-100 ease-linear"
            style={{ left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` }}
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
