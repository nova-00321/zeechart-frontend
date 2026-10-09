// Reading the chart's time axis and scroll position, so HTML laid over the chart (the events) can
// be put where the chart draws a day. The library has no public API for this, so it reaches into
// the pieces the instance keeps (the scrollbar and the time axis). Everything is guarded: if the
// library changes and a piece is missing, nothing is returned.

interface Day {
  add(amount: number, unit: 'day'): Day;
  format(pattern: string): string;
}
interface TimeAxis {
  getStartTime(): Day;
  getTimeLeft(time: Day): number;
  getTimeByLeft(left: number): Day;
}
interface Internals {
  context?: {
    getScrollbar(): { getScrollPosition(): { x: number; y: number } };
    store?: {
      getTimeAxis(): TimeAxis;
      getColumnManager(): { isCollapsed(): boolean; collapse(): void };
    };
  };
}

const internals = (instance: unknown) => (instance as Internals | null | undefined)?.context;

const parseIso = (iso: string) => {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Whole days from `from` to `to` (negative when `to` is earlier). */
const daysBetween = (from: string, to: string) =>
  Math.round((parseIso(to).getTime() - parseIso(from).getTime()) / 86_400_000);

/** The day after (or `days` after) a "YYYY-MM-DD" day, in the same format. */
export function addDaysIso(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** How far the chart is scrolled, in pixels. */
export function scrollOf(instance: unknown): { x: number; y: number } {
  return internals(instance)?.getScrollbar().getScrollPosition() ?? { x: 0, y: 0 };
}

/** Where a "YYYY-MM-DD" day starts on the time axis, in pixels from the left end of the axis. */
export function leftOfDay(instance: unknown, iso: string): number | undefined {
  const axis = internals(instance)?.store?.getTimeAxis();
  if (!axis) return undefined;
  const start = axis.getStartTime();
  return axis.getTimeLeft(start.add(daysBetween(start.format('YYYY-MM-DD'), iso), 'day'));
}

/** The "YYYY-MM-DD" day at a pixel position measured from the left end of the time axis. */
export function dayAtLeft(instance: unknown, left: number): string | undefined {
  return internals(instance)?.store?.getTimeAxis().getTimeByLeft(left).format('YYYY-MM-DD');
}

/**
 * Show or hide the chart's task list (the table on the left). The chart keeps this as its own
 * state, the one its collapse arrow toggles, and lays itself out again when it changes, so the
 * timeline takes the freed width. Does nothing when the list is already as asked.
 */
export function setTableCollapsed(instance: unknown, collapsed: boolean): void {
  const columns = internals(instance)?.store?.getColumnManager();
  if (columns && columns.isCollapsed() !== collapsed) columns.collapse();
}
