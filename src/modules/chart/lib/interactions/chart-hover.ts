import type { Task } from '../../../../shared/api/types';

export interface ChartHover {
  task: Task;
  /** Pointer position on screen, in pixels. */
  x: number;
  y: number;
}

// Which bar the pointer is over, and where. It is not React state of the chart board on purpose: the
// position changes on every mouse move, and as state of the board it made the whole board (the
// toolbar, the date picker, every table cell) render again on each move, about 25 ms apiece, so
// dragging a bar lagged. Only the tooltip listens to this.
let current: ChartHover | null = null;
const listeners = new Set<() => void>();

type Next = ChartHover | null | ((now: ChartHover | null) => ChartHover | null);

export const chartHover = {
  get: (): ChartHover | null => current,
  set(next: Next) {
    const value = typeof next === 'function' ? next(current) : next;
    if (value === current) return;
    current = value;
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
