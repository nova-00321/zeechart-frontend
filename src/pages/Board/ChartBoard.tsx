import { XGanttReact, type IOptions, type XGanttReactRef } from '@xpyjs/gantt-react';
import '@xpyjs/gantt-react/style.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Task } from '../../api/types';
import { useAppStore } from '../../store/app-store';
import { toast } from '../../store/toast-store';
import {
  buildChartData,
  chartRange,
  endMarker,
  fillerRows,
  isFiller,
  type ChartItem,
} from './chart-data';
import { createCellHost } from './chart-cell-host';
import { useChartColors, withAlpha } from './chart-colors';
import ChartControlBarPlaceholder from './ChartControlBarPlaceholder';
import ChartTooltip, { type ChartHover } from './ChartTooltip';
import EditTaskModal from './EditTaskModal';
import TaskRow from './TaskRow';

// Row height of the chart. A row of the left table and its bar share it, so they always line up.
const ROW_HEIGHT = 44;
const HEADER_HEIGHT = 48;
const TABLE_WIDTH = 380;

const noop = () => undefined;

/** "YYYY-MM-DD" from a date the chart hands back (a string, or a dayjs object). */
const toDay = (value: unknown): string =>
  typeof value === 'string'
    ? value.slice(0, 10)
    : ((value as { format?: (pattern: string) => string } | null)?.format?.('YYYY-MM-DD') ?? '');

// The color of a bar, diamond or bracket: the task's own, and nothing for the empty rows.
const itemColor = (data: unknown) =>
  isFiller(data) ? 'transparent' : (data as ChartItem).task.color;

interface ChartBoardProps {
  /** Tasks to draw instead of the selected project's (for the showcase and for tests). */
  tasks?: readonly Task[];
  /** Width of a gridline step: one day or one week. */
  unit?: 'day' | 'week';
}

// The timeline: a date header on top, the task list on the left (our TaskRow, in the chart's own
// table so that it scrolls with the bars), and on the right the grid with a vertical line per day
// or week, a horizontal divider per row, weekend shading, a red line for today, and each task's
// bar. The grid and the today line are drawn whether or not there are tasks. The chart itself is
// @xpyjs/gantt-react; this component feeds it the store's tasks and the app's colors.
export default function ChartBoard({ tasks: tasksProp, unit = 'day' }: ChartBoardProps) {
  const storeTasks = useAppStore((state) => state.tasks);
  const status = useAppStore((state) => state.tasksStatus);
  const selectedProjectId = useAppStore((state) => state.selectedProjectId);
  const tasks = tasksProp ?? storeTasks;

  const colors = useChartColors();
  // `syncKey` forces new rows (and so a repaint from the stored dates) after a drag was dropped.
  const [syncKey, setSyncKey] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const taskRows = useMemo(() => buildChartData(tasks), [tasks, syncKey]);
  const range = useMemo(() => chartRange(tasks), [tasks]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = tasks.find((task) => task.id === editingId);

  // How many rows fit in the chart. Empty rows are added after the tasks up to that many, so the
  // grid reaches the bottom instead of stopping under the last task.
  const frameRef = useRef<HTMLDivElement>(null);
  const [fitRows, setFitRows] = useState(0);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => setFitRows(Math.ceil((frame.clientHeight - HEADER_HEIGHT) / ROW_HEIGHT));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  const data = useMemo(
    () => [...taskRows, ...fillerRows(fitRows - tasks.length - 1), endMarker(range.endTime)],
    [taskRows, fitRows, tasks.length, range.endTime],
  );

  // Lets table cells hold React components. A task keeps the same cell element for as long as it
  // exists, so the chart re-creating its cells (scrolling, folding, an edit) never shows an empty one.
  const [cells] = useState(createCellHost);
  useEffect(() => {
    // Runs after the chart has been given the new rows: forget the cells of removed tasks.
    const ids = new Set<string>();
    const collect = (items: ChartItem[]) =>
      items.forEach((item) => {
        ids.add(item.id);
        collect(item.children);
      });
    collect(taskRows);
    cells.retain(ids);
  }, [cells, taskRows]);
  useEffect(() => () => cells.destroy(), [cells]);

  // Bring today into view when the chart opens and when another project is picked.
  const ganttRef = useRef<XGanttReactRef>(null);
  useEffect(() => {
    const timer = setTimeout(() => ganttRef.current?.jumpTo(), 100);
    return () => clearTimeout(timer);
  }, [selectedProjectId]);

  // --- Bar interactions -----------------------------------------------------------------------
  // The chart moves and resizes bars itself (snapping to whole days, never past the other end,
  // at least one day long) and reports the result when the pointer is released.
  const [hover, setHover] = useState<ChartHover | null>(null);
  // The selected bars are the checked tasks of the store, the same ones the task board shows
  // checked. They are kept in a ref and the chart is repainted when they change: changing the
  // options instead would rebuild the whole chart between the two clicks of a double-click.
  const checkedIds = useAppStore((state) => state.checkedTaskIds);
  const checkedRef = useRef<ReadonlySet<string>>(new Set());
  const lastBarClick = useRef(0);
  const repaint = useCallback(() => ganttRef.current?.getInstance()?.render(), []);
  useEffect(() => {
    checkedRef.current = new Set(checkedIds);
    repaint();
  }, [checkedIds, repaint]);

  // Click selects the task (and checks it in the task board). With Ctrl, Cmd or Shift it adds
  // to the selection, or takes the task out of it when it is already in.
  const onClickSlider = useCallback((event: MouseEvent, item: ChartItem) => {
    if (isFiller(item)) return;
    lastBarClick.current = event.timeStamp;
    const { checkedTaskIds, setCheckedTaskIds } = useAppStore.getState();
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      setCheckedTaskIds(
        checkedTaskIds.includes(item.id)
          ? checkedTaskIds.filter((id) => id !== item.id)
          : [...checkedTaskIds, item.id],
      );
    } else {
      setCheckedTaskIds([item.id]);
    }
  }, []);
  // A click on empty chart (the canvas, not the task list) clears the selection. Not a click on a
  // bar (told apart by its timestamp), and not the click that ends a drag (the pointer moved).
  const pressedAt = useRef({ x: 0, y: 0 });
  const rememberPress = useCallback((event: React.MouseEvent) => {
    pressedAt.current = { x: event.clientX, y: event.clientY };
  }, []);
  const clearOnEmptyClick = useCallback((event: React.MouseEvent) => {
    if ((event.target as HTMLElement).tagName !== 'CANVAS') return;
    if (event.nativeEvent.timeStamp === lastBarClick.current) return;
    if (Math.hypot(event.clientX - pressedAt.current.x, event.clientY - pressedAt.current.y) > 4)
      return;
    const { checkedTaskIds, setCheckedTaskIds } = useAppStore.getState();
    if (checkedTaskIds.length > 0) setCheckedTaskIds([]);
  }, []);
  // Double-click or right-click opens the editor.
  const openEditor = useCallback((event: MouseEvent, item: ChartItem) => {
    if (isFiller(item)) return;
    event.preventDefault();
    setHover(null);
    setEditingId(item.id);
  }, []);
  const onEnterSlider = useCallback((event: MouseEvent, item: ChartItem) => {
    if (isFiller(item)) return;
    setHover({ task: item.task, x: event.clientX, y: event.clientY });
  }, []);
  const onHoverSlider = useCallback((event: MouseEvent) => {
    setHover((current) => (current ? { ...current, x: event.clientX, y: event.clientY } : current));
  }, []);
  const onLeaveSlider = useCallback(() => setHover(null), []);
  // Drag ended: the store takes the new dates now and the API is called behind the scenes. The
  // chart reports every task the drag touched (the bar, and its groups when they stretched), each
  // with its new dates in "row". If any of them can't be read the whole drag is dropped and the
  // chart goes back to the saved dates: saving the rest would store a group's new range while the
  // task that caused it keeps its old dates.
  const onMove = useCallback((changes: { row?: ChartItem; old?: { id?: string } }[]) => {
    setHover(null);
    const instance = ganttRef.current?.getInstance();
    const moves = changes.map(({ row, old }) => {
      const source = (row ?? (old?.id ? instance?.getDataById(old.id) : undefined)) as
        ChartItem | undefined;
      if (!source || isFiller(source)) return null;
      return {
        id: source.id,
        startDate: toDay(source.startTime),
        endDate: toDay(source.endTime),
      };
    });
    if (moves.some((move) => !move || !move.startDate || !move.endDate)) {
      toast.error("Couldn't read the new dates", {
        description: 'The task stays where it was. Try the move again.',
      });
      setSyncKey((key) => key + 1);
      return;
    }
    useAppStore.getState().moveTasks(moves.filter((move) => move !== null));
  }, []);

  const options = useMemo<IOptions>(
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
      unit,
      primaryColor: colors.accent,
      resize: { enabled: true },
      row: { height: ROW_HEIGHT, indent: 16 },
      header: {
        height: HEADER_HEIGHT,
        backgroundColor: colors.card,
        color: colors.muted,
        fontSize: 12,
      },
      // The grid: lines in the strong line color so they read on both the white and the dark card.
      border: { color: colors.lineStrong },
      // Only the start is forced here; the end is held open by the invisible `endMarker` row.
      chart: { showVerticalLine: true, startTime: range.startTime },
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
            width: TABLE_WIDTH,
            headerAlign: 'left',
            render: (row) => {
              // An empty row only carries the grid: nothing to show in the list.
              if (isFiller(row.data)) return document.createElement('div');
              const item = row.data as ChartItem;
              return cells.mount(
                item.id,
                <TaskRow
                  variant="chart"
                  task={item.task}
                  outline={item.outline}
                  childCount={item.children.length}
                  checked={false}
                  onToggleChecked={noop}
                  onEdit={setEditingId}
                  onDelete={noop}
                  onDuplicate={noop}
                  onGroup={noop}
                  onUnlock={noop}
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
        height: 20,
        radius: 5,
        progress: { show: true },
        // A selected bar gets a soft glow.
        shadowColor: (row) =>
          checkedRef.current.has((row.data as ChartItem).id)
            ? withAlpha(colors.ink, 0.5)
            : undefined,
        shadowBlur: (row) => (checkedRef.current.has((row.data as ChartItem).id) ? 6 : 0),
        move: {
          // Body: move the task. Edges: change only the start or only the end. Whole days.
          enabled: (row) => !isFiller(row.data),
          byUnit: true,
          // The grips at the two ends are shown faintly while the pointer is over the bar.
          single: { left: true, right: true, opacity: 0.4 },
          // Moving a task inside a group stretches the group if it leaves the group's dates.
          link: { child: 'none', parent: 'expand' },
        },
      },
      // A milestone is a diamond and a group a summary bracket, both in the task's color.
      milestone: {
        show: true,
        shape: 'diamond',
        border: { width: 0 },
        color: (row) => itemColor(row.data),
      },
      summary: { show: true, mode: 'always', color: (row) => itemColor(row.data) },
      selection: { enabled: false },
      drag: { enabled: false },
      expand: { show: true, enabled: true },
    }),
    [data, unit, colors, cells, range],
  );

  const empty = taskRows.length === 0;
  const message = !(tasksProp || selectedProjectId)
    ? { title: 'No project selected', hint: 'Select a project to see its timeline.' }
    : status === 'loading'
      ? { title: 'Loading tasks…', hint: '' }
      : {
          title: 'Your chart is empty',
          hint: 'Add your first task above to start building the timeline.',
        };

  return (
    <section
      aria-label="Chart"
      className="flex min-h-80 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-card shadow-card"
    >
      <ChartControlBarPlaceholder />
      <div
        ref={frameRef}
        aria-label="Timeline"
        className="relative min-h-72 flex-1"
        onMouseDownCapture={rememberPress}
        onClick={clearOnEmptyClick}
      >
        <XGanttReact
          ref={ganttRef}
          options={options}
          style={{ position: 'absolute', inset: 0 }}
          onClickSlider={onClickSlider}
          onDoubleClickSlider={openEditor}
          onContextMenuSlider={openEditor}
          onEnterSlider={onEnterSlider}
          onHoverSlider={onHoverSlider}
          onLeaveSlider={onLeaveSlider}
          onMove={onMove}
        />
        {empty && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1 px-4 text-center">
            <p className="text-lead font-semibold text-ink">{message.title}</p>
            {message.hint && <p className="text-body text-ink-muted">{message.hint}</p>}
          </div>
        )}
      </div>

      <ChartTooltip hover={hover} />

      {editing && (
        <EditTaskModal key={editing.id} task={editing} onClose={() => setEditingId(null)} />
      )}
    </section>
  );
}
