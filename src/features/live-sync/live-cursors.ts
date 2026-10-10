import type { CursorAnchor } from './cursor-anchors';

// Where the others in the project are pointing (live-sync.ts fills it from the server's `cursor`
// messages; LiveCursors draws it). Not in the app store on purpose: it changes many times a second,
// and only the cursor layer should render for it (see chart-hover.ts for the same reason).

export interface LiveCursor {
  /** The tab (as in the presence list). */
  id: string;
  userId: string;
  name: string;
  /** Fractions (0..1) of the board area: where it is when `at` can't be found here. */
  x: number;
  y: number;
  /** What it is over (cursor-anchors.ts), shown over the same thing on this screen. */
  at?: CursorAnchor;
}

let cursors: readonly LiveCursor[] = [];
const listeners = new Set<() => void>();
const publish = (next: readonly LiveCursor[]) => {
  cursors = next;
  listeners.forEach((listener) => listener());
};

export const liveCursors = {
  get: (): readonly LiveCursor[] => cursors,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  /** A tab's pointer moved there. */
  move(cursor: LiveCursor) {
    const others = cursors.filter((item) => item.id !== cursor.id);
    publish([...others, cursor]);
  },
  /** A tab's pointer left the board. */
  hide(id: string) {
    if (cursors.some((item) => item.id === id)) publish(cursors.filter((item) => item.id !== id));
  },
  /** Only the tabs still in the project (from the presence list). */
  keep(ids: ReadonlySet<string>) {
    if (cursors.some((item) => !ids.has(item.id)))
      publish(cursors.filter((item) => ids.has(item.id)));
  },
  clear() {
    if (cursors.length > 0) publish([]);
  },
};

/** The element the positions are fractions of (the board below the header). */
export const CURSOR_AREA = '[data-live-cursor-area]';
