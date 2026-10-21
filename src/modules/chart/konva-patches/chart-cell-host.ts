import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

/*
 * @xpyjs/gantt draws its left table as plain DOM and asks a column's `render` function for an
 * HTMLElement per cell. It throws cells away and asks again whenever you scroll or the data
 * changes. This lets a cell show a React component: `mount(key, node)` renders the node into a
 * <div> with its own React root and returns the div for the chart to insert.
 *
 * Why the div is kept per task and not made fresh each time: React renders a new root a moment
 * after `render()` is called, so a brand-new div is empty for a frame or two. Replacing every cell
 * on each scroll or edit made the whole list blink. Asking again for the same key hands back the
 * same div (already filled in) and only updates what it shows, so a cell is never empty.
 *
 * What a cell shows is also brought up to date before the browser paints. React would render it in
 * a task of its own, after the chart's rebuild (a long task): after a drop the board and the bar
 * already showed the new dates, and the list still showed the old ones for a few hundred ms. The
 * render is done in a microtask (not at once: the chart can call this from inside a React effect,
 * where React cannot render synchronously), which still runs before the next paint.
 */

// Most roots kept at once. A task scrolled far away is dropped first, so a very long list
// doesn't keep thousands of React roots alive.
const MAX_CELLS = 300;

interface Entry {
  root: Root;
  element: HTMLElement;
}

export interface CellHost {
  /** The element showing `node` for `key` (a task id), the same one every time for that key. */
  mount: (key: string, node: ReactNode) => HTMLElement;
  /** Drop the cells of tasks that no longer exist. */
  retain: (keys: ReadonlySet<string>) => void;
  /** Unmount everything. */
  destroy: () => void;
}

export function createCellHost(): CellHost {
  const entries = new Map<string, Entry>();

  const release = (key: string) => {
    const entry = entries.get(key);
    if (!entry) return;
    entries.delete(key);
    // Not while React is rendering: unmount on the next tick.
    setTimeout(() => entry.root.unmount(), 0);
  };

  return {
    mount(key, node) {
      let entry = entries.get(key);
      if (entry) {
        // Move it to the end, so the oldest-used cells are the first to go.
        entries.delete(key);
      } else {
        const element = document.createElement('div');
        element.style.width = '100%';
        entry = { root: createRoot(element), element };
      }
      entries.set(key, entry);
      const { root } = entry;
      queueMicrotask(() => {
        try {
          flushSync(() => root.render(node));
        } catch {
          // The cell was released in the meantime (the task is gone, or the chart was torn down).
        }
      });

      if (entries.size > MAX_CELLS) {
        for (const [oldKey, old] of entries) {
          if (entries.size <= MAX_CELLS) break;
          // A cell on screen stays; only ones the chart has taken out of the page are dropped.
          if (!old.element.isConnected && oldKey !== key) release(oldKey);
        }
      }
      return entry.element;
    },
    retain(keys) {
      for (const key of [...entries.keys()]) if (!keys.has(key)) release(key);
    },
    destroy() {
      for (const key of [...entries.keys()]) release(key);
    },
  };
}
