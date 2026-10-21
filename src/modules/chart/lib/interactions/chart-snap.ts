import { DAY_MS } from '../../../../shared/utils/date';
import type { Task } from '../../../../shared/api/types';
import { addDaysIso, leftOfDay } from '../layout/chart-axis';

// Snapping a dragged bar to the other tasks' edges. While a bar is moved or resized, the edge being
// dragged is compared with every other task's start and end; when it comes within a few pixels of
// one, a guide line is shown there, and on release the dragged edge takes that day. The chart has no
// event for "a bar is moving", so this reads the dragging bar from the chart's rows on every draw.
// Everything is guarded: if the library changes and a piece is missing, there is simply no snap.

/** How close, in pixels, an edge has to come to another to snap to it. */
export const SNAP_PX = 8;

interface DayLike {
  diff(other: DayLike, unit: 'second'): number;
  add(amount: number, unit: 'second'): DayLike;
}
interface SliderLike {
  isDragging?: boolean;
  task?: { id: string; startTime?: DayLike; endTime?: DayLike };
  dragAnchorStart?: DayLike;
  dragAnchorEnd?: DayLike;
}
interface Internals {
  context?: {
    store?: { getTimeAxis?: () => { getTimeLeft: (time: DayLike) => number } };
    renderer?: {
      chart?: { bodyGroup?: { rowsCache?: Map<string, { slider?: SliderLike }> } };
    };
  };
}

/** Where a dragged edge snaps: which task and edge, the day it takes, and the line's place. */
export interface SnapTarget {
  taskId: string;
  edge: 'start' | 'end';
  /** The day boundary it goes to: the first day for a start, the day after the last for an end. */
  boundary: string;
  /** Pixels from the left of the whole timeline (scroll not taken off). */
  left: number;
}

const draggingSlider = (instance: unknown): SliderLike | null => {
  const rows = (instance as Internals | null | undefined)?.context?.renderer?.chart?.bodyGroup
    ?.rowsCache;
  if (!rows) return null;
  for (const row of rows.values()) if (row.slider?.isDragging) return row.slider;
  return null;
};

/** The ids of a task and of everything under it: their edges move with it, so they don't count. */
const blockOf = (tasks: readonly Task[], id: string) => {
  const ids = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const task of tasks) {
      if (task.parentId && ids.has(task.parentId) && !ids.has(task.id)) {
        ids.add(task.id);
        grew = true;
      }
    }
  }
  return ids;
};

/**
 * The snap for the bar being dragged now, or null (no drag, or no edge close enough). A move can
 * snap either end; a resize only the end being dragged.
 */
export function findSnap(instance: unknown, tasks: readonly Task[]): SnapTarget | null {
  const slider = draggingSlider(instance);
  const axis = (instance as Internals | null | undefined)?.context?.store?.getTimeAxis?.();
  const task = slider?.task;
  if (!slider || !axis || !task?.startTime || !task.endTime) return null;
  const startMoved =
    !slider.dragAnchorStart || task.startTime.diff(slider.dragAnchorStart, 'second') !== 0;
  const endMoved = !slider.dragAnchorEnd || task.endTime.diff(slider.dragAnchorEnd, 'second') !== 0;
  if (!startMoved && !endMoved) return null;

  // The edges as drawn now: the end is the last second of the last day, so its edge is one second on.
  const edges: { edge: 'start' | 'end'; left: number }[] = [];
  if (startMoved) edges.push({ edge: 'start', left: axis.getTimeLeft(task.startTime) });
  if (endMoved) edges.push({ edge: 'end', left: axis.getTimeLeft(task.endTime.add(1, 'second')) });

  const skip = blockOf(tasks, task.id);
  let best: SnapTarget | null = null;
  let bestDistance = SNAP_PX + 0.5;
  for (const other of tasks) {
    if (skip.has(other.id)) continue;
    const boundaries = [other.startDate.slice(0, 10), addDaysIso(other.endDate.slice(0, 10), 1)];
    for (const boundary of boundaries) {
      const left = leftOfDay(instance, boundary);
      if (left === undefined) continue;
      for (const edge of edges) {
        const distance = Math.abs(edge.left - left);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { taskId: task.id, edge: edge.edge, boundary, left };
        }
      }
    }
  }
  return best;
}

/**
 * The dates a dropped bar gets once snapped. `from` are its dates before the drag, `to` where it was
 * dropped. A resize moves only the snapped end; a move shifts both ends by the same days.
 */
export function snapDates(
  snap: SnapTarget,
  from: { startDate: string; endDate: string },
  to: { startDate: string; endDate: string },
): { startDate: string; endDate: string } | null {
  const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
  const moved = days(from.startDate, to.startDate) === days(from.endDate, to.endDate);
  const edgeDay = snap.edge === 'start' ? to.startDate : addDaysIso(to.endDate, 1);
  const shift = days(edgeDay, snap.boundary);
  if (shift === 0) return to;
  const result =
    moved && to.startDate !== from.startDate
      ? { startDate: addDaysIso(to.startDate, shift), endDate: addDaysIso(to.endDate, shift) }
      : snap.edge === 'start'
        ? { startDate: snap.boundary, endDate: to.endDate }
        : { startDate: to.startDate, endDate: addDaysIso(snap.boundary, -1) };
  return result.endDate < result.startDate ? null : result;
}
