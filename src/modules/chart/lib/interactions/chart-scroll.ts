import type Konva from 'konva';
import { daysBetween } from '../layout/chart-view';

// Scrolling the chart by code. The library has no public API for a pixel position, so this reaches
// into the pieces it keeps inside its instance (the scrollbar, the time axis and the Konva stage).
// Everything here is guarded: if the library changes and a piece is missing, nothing happens.

interface Day {
  add(amount: number, unit: 'day'): Day;
  format(pattern: string): string;
}
interface Scrollbar {
  scrollTo(position: { x?: number; y?: number }, source?: string): void;
  getScrollPosition(): { x: number; y: number };
}
interface TimeAxis {
  getStartTime(): Day;
  getTimeLeft(time: Day): number;
  getTimeByLeft(left: number): Day;
}
interface Internals {
  context?: {
    getScrollbar(): Scrollbar;
    store?: { getTimeAxis(): TimeAxis };
    renderer?: { chart?: { stage?: Konva.Stage } };
  };
}

const internals = (instance: unknown) => (instance as Internals | null | undefined)?.context;

/** A moment on the time axis, kept as a plain object that stays right when the scale changes. */
export type AxisDate = Day;

export function scrollLeftOf(instance: unknown): number {
  return internals(instance)?.getScrollbar().getScrollPosition().x ?? 0;
}

export function scrollTopOf(instance: unknown): number {
  return internals(instance)?.getScrollbar().getScrollPosition().y ?? 0;
}

/** Scroll to a pixel position in both directions at once (the chart keeps it inside the content). */
export function scrollToPosition(instance: unknown, position: { x: number; y: number }): void {
  internals(instance)
    ?.getScrollbar()
    .scrollTo({ x: Math.max(0, position.x), y: Math.max(0, position.y) }, 'drag');
}

/**
 * Lay the chart out now. The chart does this by itself a moment after its options change, and until
 * then the scrollbar still has the old content width and would stop a scroll at the old end.
 */
export function layoutNow(instance: unknown): void {
  (instance as { render?: () => void } | null | undefined)?.render?.();
}

/** Scroll to `x` pixels at once (no easing, so that dragging follows the pointer). */
export function scrollToX(instance: unknown, x: number): void {
  internals(instance)
    ?.getScrollbar()
    .scrollTo({ x: Math.max(0, x) }, 'drag');
}

/**
 * Stop the bobbing of the little triangle over the "today" line. The chart runs it as an endless
 * animation, so the whole header is redrawn 60 times a second even when nothing happens: a chart
 * that is only open used a third of a CPU core. Without it the chart draws only when something
 * changes. Returns true once the animation is found (and stopped).
 */
export function stopTodayBounce(instance: unknown): boolean {
  const chart = internals(instance)?.renderer?.chart as Record<string, unknown> | undefined;
  if (!chart) return false;
  let found = false;
  for (const part of Object.values(chart)) {
    const animation = (part as { arrowAnimation?: { stop?: () => void } } | null)?.arrowAnimation;
    if (animation?.stop) {
      animation.stop();
      found = true;
    }
  }
  return found;
}

/** The day in the middle of the visible part of the timeline. */
export function dateInCenter(instance: unknown, viewportWidth: number): AxisDate | undefined {
  const context = internals(instance);
  const axis = context?.store?.getTimeAxis();
  if (!context || !axis) return undefined;
  return axis.getTimeByLeft(context.getScrollbar().getScrollPosition().x + viewportWidth / 2);
}

/** Scroll so that `date` is in the middle of the visible part. */
export function scrollDateToCenter(instance: unknown, date: AxisDate, viewportWidth: number): void {
  const axis = internals(instance)?.store?.getTimeAxis();
  if (axis) scrollToX(instance, axis.getTimeLeft(date) - viewportWidth / 2);
}

/** The axis moment of a "YYYY-MM-DD" day, or undefined while the axis is not ready. */
export function axisDateOf(instance: unknown, iso: string): AxisDate | undefined {
  const axis = internals(instance)?.store?.getTimeAxis();
  if (!axis) return undefined;
  const start = axis.getStartTime();
  return start.add(daysBetween(start.format('YYYY-MM-DD'), iso), 'day');
}

/**
 * Whether a press at this pointer position is on the empty grid: not on a bar (or its grips), a
 * link or one of the dots that start a link. Only then does dragging pan the timeline.
 */
export function isEmptyGrid(
  instance: unknown,
  event: { clientX: number; clientY: number },
): boolean {
  const stage = internals(instance)?.renderer?.chart?.stage;
  if (!stage) return false;
  const box = stage.container().getBoundingClientRect();
  const shape = stage.getIntersection({ x: event.clientX - box.left, y: event.clientY - box.top });
  for (let node: Konva.Node | null = shape; node && node !== stage; node = node.getParent()) {
    const id = node.id();
    if (id.startsWith('chart-slider-bar-') || id.startsWith('link-group-')) return false;
    if (node.name() === 'point-group') return false;
  }
  return true;
}
