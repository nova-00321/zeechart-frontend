import { XGanttReact, type IOptions, type XGanttReactRef } from '@xpyjs/gantt-react';
import '@xpyjs/gantt-react/style.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Task } from '../../api/types';
import { useAppStore } from '../../store/app-store';
import {
  buildChartData,
  chartRange,
  endMarker,
  fillerRows,
  isFiller,
  type ChartItem,
} from './chart-data';
import { createCellHost } from './chart-cell-host';
import { useChartColors } from './chart-colors';
import ChartControlBarPlaceholder from './ChartControlBarPlaceholder';
import EditTaskModal from './EditTaskModal';
import TaskRow from './TaskRow';

// Row height of the chart. A row of the left table and its bar share it, so they always line up.
const ROW_HEIGHT = 40;
const HEADER_HEIGHT = 48;
const TABLE_WIDTH = 380;

const noop = () => undefined;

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
  const taskRows = useMemo(() => buildChartData(tasks), [tasks]);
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
      // Bars use the task's own color. Editing on the chart (drag, resize) comes later.
      bar: {
        backgroundColor: (row) => itemColor(row.data),
        // Slimmer than the row, so the "Today" tag at the top of the first row stays readable.
        height: 14,
        move: { enabled: false },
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
      <div ref={frameRef} aria-label="Timeline" className="relative min-h-72 flex-1">
        <XGanttReact ref={ganttRef} options={options} style={{ position: 'absolute', inset: 0 }} />
        {empty && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1 px-4 text-center">
            <p className="text-lead font-semibold text-ink">{message.title}</p>
            {message.hint && <p className="text-body text-ink-muted">{message.hint}</p>}
          </div>
        )}
      </div>

      {editing && (
        <EditTaskModal key={editing.id} task={editing} onClose={() => setEditingId(null)} />
      )}
    </section>
  );
}
