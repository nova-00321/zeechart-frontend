import type { IOptions } from '@xpyjs/gantt-react';
import { useCallback, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import type { Dependency, Task } from '../../../shared/api/types';
import { toIsoDate } from '../../../shared/utils/date';
import { TaskRow } from '../../tasks';
import { EventsLaneLabel } from '../components/EventLayer';
import { scrollTopOf } from '../lib/interactions/chart-scroll';
import type { createCellHost } from '../lib/konva-patches/chart-cell-host';
import { LINK_WIDTH } from '../lib/konva-patches/chart-konva';
import { EVENTS_LANE_ID, isEventsLane, isFiller, type ChartItem } from '../lib/layout/chart-data';
import {
  BAR_HEIGHT,
  currentRowHeight,
  HALF_BAR_HEIGHT,
  handlerWidth,
  HEADER_HEIGHT,
  TABLE_WIDTH,
} from '../lib/layout/chart-dimensions';
import { withAlpha, type ChartColors } from '../lib/layout/chart-colors';
import { forgetColumnWidths, isExpanded } from '../lib/layout/chart-rows';
import { useCanvasLabels } from './use-canvas-labels';
import type { scaleFor } from '../lib/layout/chart-view';

const noop = () => undefined;

// The color of a bar, diamond or bracket: the task's own, and nothing for the empty rows.
const itemColor = (data: unknown) =>
  isFiller(data) ? 'transparent' : (data as ChartItem).task.color;

interface ChartOptions {
  data: unknown[];
  tasks: readonly Task[];
  dependencies: readonly Dependency[];
  /** The links as the chart draws them (see useLinkSelection). */
  links: NonNullable<NonNullable<IOptions['links']>['data']>;
  scale: ReturnType<typeof scaleFor>;
  /** The first day of the timeline (only it: the range as a whole is a new object on every load). */
  rangeStart: string;
  colors: ChartColors;
  cells: ReturnType<typeof createCellHost>;
  rowHeight: number;
  half: boolean;
  locked: boolean;
  eventsCount: number;
  addEvent: (day: string) => void;
  setEditingId: (id: string | null) => void;
  /** The selected bars (see useBarSelection): they get a glow. */
  checkedRef: RefObject<ReadonlySet<string>>;
  instanceOf: () => unknown;
  frameRef: RefObject<HTMLDivElement | null>;
  pointer: RefObject<{ x: number; y: number }>;
}

/**
 * Everything the chart library is given: its options object, and what its canvas hooks draw (see
 * useCanvasLabels). A new options object makes the library update the chart.
 */
export function useChartOptions(input: ChartOptions): IOptions {
  const { data, tasks, dependencies, links, scale, rangeStart, colors, cells } = input;
  const { rowHeight, half, locked, eventsCount, addEvent, setEditingId } = input;
  const { checkedRef, instanceOf, frameRef, pointer } = input;

  useCanvasLabels(tasks, dependencies, colors, half, rowHeight);

  // While a row is dragged: is the pointer in the middle half of the row under it? That is where the
  // library drops "inside" (the top and bottom quarters are before and after), worked out the same way.
  const pointerInRowMiddle = useCallback(() => {
    const root = frameRef.current?.querySelector('.x-gantt');
    const instance = instanceOf();
    if (!root || !instance) return false;
    const y =
      pointer.current.y - root.getBoundingClientRect().top - HEADER_HEIGHT + scrollTopOf(instance);
    const height = currentRowHeight();
    const inRow = ((y % height) + height) % height;
    return inRow >= height * 0.25 && inRow <= height * 0.75;
  }, [instanceOf, frameRef, pointer]);
  // Whether any task is in a group: the library then gives its first column room for a fold arrow.
  const nested = useMemo(() => tasks.some((task) => task.parentId), [tasks]);
  // The Task column's width changes with it, which the chart's update would ignore (see
  // forgetColumnWidths). A layout effect: it runs before the chart is given the new options.
  const widthsFor = useRef(nested);
  useLayoutEffect(() => {
    if (widthsFor.current === nested) return;
    widthsFor.current = nested;
    forgetColumnWidths(instanceOf());
  }, [nested, instanceOf]);

  return useMemo<IOptions>(
    () => ({
      data,
      fields: {
        id: 'id',
        startTime: 'startTime',
        endTime: 'endTime',
        name: 'name',
        progress: 'progress',
        children: 'children',
        type: 'type',
      },
      // Days, weeks or months, and how wide a cell is, from the zoom.
      scaleUnit: scale.scaleUnit,
      primaryColor: colors.accent,
      resize: { enabled: true },
      // Scrolling is by dragging the chart and the wheel; no scrollbars are drawn over it.
      scrollbar: { showHorizontal: false, showVertical: false },
      row: { height: rowHeight, indent: 16 },
      header: {
        height: HEADER_HEIGHT,
        backgroundColor: colors.card,
        color: colors.muted,
        fontSize: 12,
      },
      // The grid: lines in the strong line color so they read on both the white and the dark card.
      border: { color: colors.lineStrong },
      // Only the start is forced here; the end is held open by the invisible `endMarker` row.
      chart: { showVerticalLine: true, startTime: rangeStart },
      // An end date is the whole day, so a one-day task fills one cell.
      date: { endOf: 'end' },
      weekend: { show: true, backgroundColor: colors.muted, opacity: 0.12 },
      // Today: a solid red line with a "Today" tag, above the grid and the bars.
      today: {
        show: true,
        type: 'line',
        backgroundColor: colors.danger,
        opacity: 1,
        width: 2,
      },
      table: {
        columns: [
          {
            field: 'name',
            label: 'Task',
            width: TABLE_WIDTH - handlerWidth(nested),
            headerAlign: 'left',
            render: (row) => {
              // The Events row says what it is; any other empty row only carries the grid.
              if (isEventsLane(row.data)) {
                return cells.mount(
                  EVENTS_LANE_ID,
                  <EventsLaneLabel
                    count={eventsCount}
                    onAdd={() => addEvent(toIsoDate(new Date()))}
                    locked={locked}
                    compact={half}
                  />,
                );
              }
              if (isFiller(row.data)) return document.createElement('div');
              const item = row.data as ChartItem;
              return cells.mount(
                item.id,
                <TaskRow
                  variant="chart"
                  task={item.task}
                  outline={item.outline}
                  childCount={item.children.length}
                  collapsed={!isExpanded(instanceOf(), item.id)}
                  checked={false}
                  onToggleChecked={noop}
                  // Locked: nothing in the row may open the editor, whatever calls onEdit.
                  onEdit={locked ? noop : setEditingId}
                  onDelete={noop}
                  onDuplicate={noop}
                  onGroup={noop}
                  onUnlock={noop}
                  readOnly={locked}
                  compact={half}
                />,
              );
            },
          },
        ],
      },
      // Bars use the task's own color; the done part of a bar is drawn lighter.
      bar: {
        backgroundColor: (row) => itemColor(row.data),
        // A little shorter than the row, so the "Today" tag at the top of a row stays readable.
        height: half ? HALF_BAR_HEIGHT : BAR_HEIGHT,
        radius: 5,
        progress: { show: true },
        // A selected bar gets a soft glow.
        shadowColor: (row) =>
          checkedRef.current.has((row.data as ChartItem).id)
            ? withAlpha(colors.ink, 0.5)
            : undefined,
        shadowBlur: (row) => (checkedRef.current.has((row.data as ChartItem).id) ? 6 : 0),
        move: {
          // Body: move the task. Edges: change only the start or only the end. Whole days. Not
          // while the chart is locked.
          enabled: (row) => !locked && !isFiller(row.data),
          byUnit: true,
          // A bar cannot be dragged past the ends of the timeline. Without this, holding a bar's edge
          // at the end made the chart add days to the timeline again and again while the view crept
          // along, and the whole timeline shook to the right. The range is changed with the date
          // range picker, or by editing the task's dates.
          lock: true,
          // The grips at the two ends are shown faintly while the pointer is over the bar.
          // They resize the task, so a locked chart has none (`enabled` above does not cover them).
          single: { left: !locked, right: !locked, opacity: 0.4 },
          // Moving a task inside a group stretches the group if it leaves the group's dates.
          link: { child: 'fixed', parent: 'expand' },
        },
      },
      // A milestone is a diamond and a group a summary bracket, both in the task's color.
      milestone: {
        show: true,
        shape: 'diamond',
        border: { width: 0 },
        color: (row) => itemColor(row.data),
        // The name sits beside the diamond.
        label: {
          show: true,
          text: (row) => (isFiller(row.data) ? '' : (row.data as ChartItem).task.name),
          position: 'top-right',
          fontSize: 12,
          fontFamily: 'system-ui, sans-serif',
          color: colors.ink,
        },
      },
      // A group's bracket can be dragged: its tasks move with it.
      summary: {
        show: true,
        mode: 'always',
        color: (row) => itemColor(row.data),
        move: { enabled: !locked },
      },
      links: {
        data: links,
        key: 'id',
        show: true,
        color: colors.muted,
        width: LINK_WIDTH,
        // Room before the head for the last bend to curve.
        distance: 28,
        create: {
          enabled: !locked,
          mode: 'hover',
          color: colors.accent,
          // Any task or group can be linked, but not the empty rows.
          from: (row) => !isFiller(row.data),
          to: (row) => !isFiller(row.data),
        },
        move: { enabled: false },
        enableCycleDetection: true,
      },
      selection: { enabled: false },
      // Rows of the list can be dragged to another place; the Events row and the empty rows not.
      drag: {
        enabled: (row: { data: unknown }) => !locked && !isFiller(row.data),
        drop: {
          // Not onto the Events row or the empty rows. Into a group, or into a plain task (which then
          // becomes a group holding it); not into a milestone: in the middle of a milestone's row
          // the drop is refused, so the indicator never shows "into" there.
          allowed: (target: { data: unknown }) => {
            if (isFiller(target.data)) return false;
            if ((target.data as ChartItem).task.type !== 'milestone') return true;
            return !pointerInRowMiddle();
          },
          crossLevel: true,
        },
        // Where the row will land is drawn at full strength (and made bolder in theme/chart.css).
        targetOpacity: 1,
      },
      expand: { show: true, enabled: true },
      // The button on the divider that folds the task list: the card's color, so it follows the
      // theme (the library's default is white, also in dark mode). Its arrow: theme/chart.css.
      collapse: { show: true, backgroundColor: colors.card },
    }),
    [
      data,
      scale,
      colors,
      cells,
      rangeStart,
      links,
      eventsCount,
      addEvent,
      nested,
      pointerInRowMiddle,
      rowHeight,
      half,
      locked,
      setEditingId,
      checkedRef,
      instanceOf,
    ],
  );
}
