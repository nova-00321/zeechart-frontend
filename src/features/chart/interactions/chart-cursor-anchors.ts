import type { ChartAnchors, CursorAnchor, Placed } from '../../live-sync';
import { addDaysIso, dayAtLeft, leftOfDay, scrollOf } from '../layout/chart-axis';

// The chart's part of the live cursors (see features/live-sync/cursor-anchors.ts): a point over the
// timeline is sent as a day and a row, a point over the task list as a row, and turned back into a
// point with this screen's own zoom, scroll, row height and folded groups. Rows are the library's
// visible rows (tasks, the Events lane, the empty filler rows), named by their ids.

interface RowNode {
  id: string;
  parent?: RowNode;
}
interface RowTree {
  getVisibleTasks?: () => RowNode[];
  getTaskById?: (id: string) => RowNode | undefined;
}
interface Internals {
  context?: { store?: { getDataManager?: () => RowTree } };
}

const rowsOf = (instance: unknown) =>
  (instance as Internals | null | undefined)?.context?.store?.getDataManager?.();

const FILLER = '__filler-';
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const inside = (box: DOMRect, x: number, y: number) =>
  x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

interface Source {
  frame: () => HTMLElement | null;
  instance: () => unknown;
  /** Height of the dates header above the rows, in pixels. */
  headerHeight: number;
  rowHeight: () => number;
}

export function chartAnchors({ frame, instance, headerHeight, rowHeight }: Source): ChartAnchors {
  const parts = () => {
    const root = frame();
    return {
      chart: root?.querySelector<HTMLElement>('.x-gantt-chart') ?? null,
      table: root?.querySelector<HTMLElement>('.x-gantt-table') ?? null,
    };
  };

  /** The row under a point `y` pixels below the top of the area (header included), or null. */
  const rowAt = (y: number) => {
    const tree = rowsOf(instance());
    const rows = tree?.getVisibleTasks?.();
    if (!rows) return null;
    const height = rowHeight();
    const down = y - headerHeight + scrollOf(instance()).y;
    const index = Math.floor(down / height);
    const row = rows[index];
    return row ? { id: row.id, ry: clamp01((down - index * height) / height) } : null;
  };

  /** Where a row starts, in pixels below the top of the area; null: not on this screen at all. */
  const topOfRow = (id: string): number | null => {
    const tree = rowsOf(instance());
    const rows = tree?.getVisibleTasks?.();
    if (!tree || !rows) return null;
    let index = rows.findIndex((row) => row.id === id);
    // A task in a group folded here: its group's row.
    for (let node = tree.getTaskById?.(id)?.parent; index < 0 && node; node = node.parent) {
      index = rows.findIndex((row) => row.id === node!.id);
    }
    // An empty row this screen doesn't draw (it is shorter): counted on below the last one.
    if (index < 0 && id.startsWith(FILLER)) {
      const first = rows.findIndex((row) => row.id.startsWith(FILLER));
      const n = Number(id.slice(FILLER.length));
      if (Number.isInteger(n)) index = (first < 0 ? rows.length : first) + n;
    }
    if (index < 0) return null;
    return headerHeight + index * rowHeight() - scrollOf(instance()).y;
  };

  return {
    anchorAt(clientX, clientY) {
      const { chart, table } = parts();
      const axis = instance();
      if (!axis) return undefined;
      const chartBox = chart?.getBoundingClientRect();
      if (chartBox && inside(chartBox, clientX, clientY)) {
        const left = clientX - chartBox.left + scrollOf(axis).x;
        const day = dayAtLeft(axis, left);
        const start = day ? leftOfDay(axis, day) : undefined;
        const next = day ? leftOfDay(axis, addDaysIso(day, 1)) : undefined;
        if (!day || start === undefined || next === undefined || next <= start) return undefined;
        const dx = clamp01((left - start) / (next - start));
        const y = clientY - chartBox.top;
        if (y < headerHeight) return { k: 't', day, dx, row: null, ry: clamp01(y / headerHeight) };
        const row = rowAt(y);
        return row ? { k: 't', day, dx, row: row.id, ry: row.ry } : undefined;
      }
      const tableBox = table?.getBoundingClientRect();
      if (tableBox && tableBox.width > 0 && inside(tableBox, clientX, clientY)) {
        const y = clientY - tableBox.top;
        const row = y >= headerHeight ? rowAt(y) : null;
        if (!row) return undefined;
        const fx = clamp01((clientX - tableBox.left) / tableBox.width);
        return { k: 'l', fx, row: row.id, ry: row.ry };
      }
      return undefined;
    },

    place(at: Extract<CursorAnchor, { k: 't' | 'l' }>): Placed {
      const { chart, table } = parts();
      const axis = instance();
      if (!axis) return null;
      const box = (at.k === 't' ? chart : table)?.getBoundingClientRect();
      if (!box) return null;
      if (box.width === 0) return 'away';
      let x: number;
      if (at.k === 't') {
        const start = leftOfDay(axis, at.day);
        const next = leftOfDay(axis, addDaysIso(at.day, 1));
        if (start === undefined || next === undefined) return null;
        x = box.left + start + at.dx * (next - start) - scrollOf(axis).x;
      } else {
        x = box.left + at.fx * box.width;
      }
      let y: number;
      if (at.k === 't' && at.row === null) {
        y = box.top + at.ry * headerHeight;
      } else {
        const top = topOfRow(at.row as string);
        if (top === null) return null;
        y = box.top + top + at.ry * rowHeight();
        // Scrolled up under the dates header: out of view.
        if (y < box.top + headerHeight) return 'away';
      }
      return inside(box, x, y) ? { x, y } : 'away';
    },
  };
}
