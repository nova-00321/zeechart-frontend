import type { Task } from '../../../../shared/api/types';
import { toIsoDate } from '../../../../shared/utils/date';
import { buildTaskTree, type TaskNode } from '../../../tasks';

/** One row of the chart, in the shape @xpyjs/gantt reads (see the `fields` option in ChartBoard). */
export interface ChartItem {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  progress: number;
  type: 'task' | 'milestone' | 'summary';
  children: ChartItem[];
  /** The full task, so the left table can draw it with TaskRow and the bars can use its color. */
  task: Task;
  /** Outline number ("2", "2.1"), the same one the task board shows. */
  outline: string;
}

// The chart calls a group a "summary".
const CHART_TYPE: Record<string, ChartItem['type']> = {
  task: 'task',
  milestone: 'milestone',
  group: 'summary',
};

/**
 * Turns the flat task list (`parentId` + `order`) into the nested rows the chart wants.
 * Siblings are sorted by `order`; a task whose parent is missing becomes a top-level row. The
 * chart flattens this tree once, in this order, for the left table and for the bar rows alike,
 * so a task's row in the list is always the row of its bar.
 */
export function buildChartData(tasks: readonly Task[]): ChartItem[] {
  const byOrder = [...tasks].sort((a, b) => a.order - b.order);
  const toItem = ({ task, outline, children }: TaskNode): ChartItem => ({
    id: task.id,
    name: task.name,
    // Dates are whole days; "2026-10-09" as an end means the end of that day.
    startTime: task.startDate.slice(0, 10),
    endTime: task.endDate.slice(0, 10),
    progress: task.progress,
    type: CHART_TYPE[task.type] ?? 'task',
    children: children.map(toItem),
    task,
    outline,
  });
  return buildTaskTree(byOrder).map(toItem);
}

/** An empty row that only exists to carry the grid down to the bottom of the chart. */
export interface FillerItem {
  id: string;
  name: '';
  type: 'task' | 'milestone';
  children: [];
  filler: true;
  /** The Events row at the top: it has no bar, the events are drawn over it. */
  lane?: true;
  startTime?: string;
  endTime?: string;
}

export const isFiller = (row: unknown): row is FillerItem =>
  typeof row === 'object' && row !== null && 'filler' in row;

export const EVENTS_LANE_ID = '__events-lane';

/** The first row of the chart: the lane the project's events are drawn on. It never has a bar. */
export const eventsLaneRow = (): FillerItem => ({
  id: EVENTS_LANE_ID,
  name: '',
  type: 'task',
  children: [],
  filler: true,
  lane: true,
});

export const isEventsLane = (row: unknown): boolean =>
  typeof row === 'object' && row !== null && 'lane' in row;

/**
 * `count` empty rows. The chart only draws its grid (horizontal dividers, vertical day lines,
 * weekend shading) behind rows that exist, so with few or no tasks the grid would stop under
 * the last task. Rows without dates draw no bar and fill the chart's height.
 */
export const fillerRows = (count: number): FillerItem[] =>
  Array.from({ length: Math.max(0, count) }, (_, index) => ({
    id: `__filler-${index}`,
    name: '',
    type: 'task',
    children: [],
    filler: true,
  }));

/**
 * An invisible, dated row at the last day to show. The chart's own `chart.endTime` option is reset
 * to today whenever the options are updated (a bug in 0.1.3), but the chart does stretch to the
 * latest date in the data, so this row holds the end open. It draws nothing (see the colors in
 * ChartBoard) and is the last row of the grid.
 */
export const endMarker = (endTime: string): FillerItem => ({
  id: '__end-marker',
  name: '',
  type: 'milestone',
  children: [],
  filler: true,
  startTime: endTime,
  endTime,
});

const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/**
 * The days the chart shows: every task plus today, with a week before and at least two months
 * after today. Without this the chart starts at the first task, and an empty chart, or one whose
 * tasks are all in the past or future, would not show today's line.
 */
export function chartRange(
  tasks: readonly Pick<Task, 'startDate' | 'endDate'>[],
  today = new Date(),
) {
  const iso = (date: Date) => toIsoDate(date);
  const todayIso = iso(today);
  // ISO dates compare correctly as plain text.
  const first = tasks.reduce(
    (min, task) => (task.startDate.slice(0, 10) < min ? task.startDate.slice(0, 10) : min),
    todayIso,
  );
  const last = tasks.reduce(
    (max, task) => (task.endDate.slice(0, 10) > max ? task.endDate.slice(0, 10) : max),
    todayIso,
  );
  const parse = (value: string) => {
    const [y = 0, m = 1, d = 1] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const end = addDays(parse(last), 14);
  const minEnd = addDays(today, 60);
  return {
    startTime: iso(addDays(parse(first), -7)),
    endTime: iso(end > minEnd ? end : minEnd),
  };
}
