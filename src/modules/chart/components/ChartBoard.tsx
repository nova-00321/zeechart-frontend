import { XGanttReact, type XGanttReactRef } from '@xpyjs/gantt-react';
import '@xpyjs/gantt-react/style.css';
import { useCallback, useMemo, useRef } from 'react';
import type { Dependency, Task } from '../../../shared/api/types';
import { ExitFullscreenIcon, FullscreenIcon } from '../../../shared/icons/icons';
import Tooltip from '../../../shared/ui/components/Tooltip';
import { canEditProject, editLocked, useAppStore } from '../../../shared/store/app-store';
import { useEditingTask } from '../../tasks';
import ChartControlBar from './ChartControlBar';
import ChartDialogs from './ChartDialogs';
import ChartTooltip from './ChartTooltip';
import { EventBands, EventStrip } from './EventLayer';
import { useBarDrag } from '../hooks/use-bar-drag';
import { useBarSelection } from '../hooks/use-bar-selection';
import { useCellHost } from '../hooks/use-cell-host';
import { useChartEvents } from '../hooks/use-chart-events';
import { useChartLibraryFixes } from '../hooks/use-chart-library-fixes';
import { useChartMenus } from '../hooks/use-chart-menus';
import { useChartOptions } from '../hooks/use-chart-options';
import { useDoubleTap } from '../hooks/use-double-tap';
import { useFrameSize } from '../hooks/use-frame-size';
import { useFullscreenPanel } from '../hooks/use-fullscreen-panel';
import { useGridPan } from '../hooks/use-grid-pan';
import { useLinkSelection } from '../hooks/use-link-selection';
import { useLiveCursorAnchors } from '../hooks/use-live-cursor-anchors';
import { useOnLock } from '../hooks/use-on-lock';
import { usePointer } from '../hooks/use-pointer';
import { useRowOrder } from '../hooks/use-row-order';
import { useStableHandler } from '../hooks/use-stable-handler';
import { useTimelineNavigation } from '../hooks/use-timeline-navigation';
import { clearBadgeHover, installChartPatches } from '../lib/konva-patches/chart-konva';
import { useChartColors } from '../lib/layout/chart-colors';
import { buildChartData, endMarker, eventsLaneRow, fillerRows } from '../lib/layout/chart-data';
import { HALF_ROW_HEIGHT, HEADER_HEIGHT, ROW_HEIGHT } from '../lib/layout/chart-dimensions';
import { dayWidth, effectiveRange, scaleFor } from '../lib/layout/chart-view';

// The timeline: a date header on top, the task list on the left (our TaskRow, in the chart's own
// table so that it scrolls with the bars), and on the right the grid with a vertical line per day
// or week, a horizontal divider per row, weekend shading, a red line for today, and each task's
// bar. The grid and the today line are drawn whether or not there are tasks. The chart itself is
// @xpyjs/gantt-react; this component feeds it the store's tasks and the app's colors. Each part of
// what the chart does is a hook in hooks/ (#64): this puts them together.

// Rounded links, the lag badge and the names on the bars (see chart-konva.ts).
installChartPatches();

interface ChartBoardProps {
  /** Tasks to draw instead of the selected project's (for the showcase and for tests). */
  tasks?: readonly Task[];
  /** Links to draw instead of the selected project's. */
  dependencies?: readonly Dependency[];
}

export default function ChartBoard({
  tasks: tasksProp,
  dependencies: dependenciesProp,
}: ChartBoardProps) {
  const storeTasks = useAppStore((state) => state.tasks);
  const storeDependencies = useAppStore((state) => state.dependencies);
  const status = useAppStore((state) => state.tasksStatus);
  const tasksProjectId = useAppStore((state) => state.tasksProjectId);
  const selectedProjectId = useAppStore((state) => state.selectedProjectId);
  const tasks = tasksProp ?? storeTasks;
  const dependencies = useMemo(
    () => dependenciesProp ?? (tasksProp ? [] : storeDependencies),
    [dependenciesProp, tasksProp, storeDependencies],
  );
  const colors = useChartColors();
  const taskRows = useMemo(() => buildChartData(tasks), [tasks]);
  // The view comes from the store (the toolbar changes it): how far the timeline is zoomed, and
  // the days it covers when the user has chosen them.
  const zoom = useAppStore((state) => state.zoom);
  const visibleRange = useAppStore((state) => state.visibleRange);
  const storeEvents = useAppStore((state) => state.events);
  const showEvents = useAppStore((state) => state.showEvents);
  // The Lock switch: on, the chart only shows the plan. Nothing in it moves, links or edits (no
  // drags, no menus, no editor, no edits in the list); scrolling, zoom, folding and hover still work.
  const locked = useAppStore(editLocked);
  const canEdit = useAppStore(canEditProject);
  // The Half switch: rows (and bars) half as tall.
  const half = useAppStore((state) => state.halfRows);
  const rowHeight = half ? HALF_ROW_HEIGHT : ROW_HEIGHT;
  const range = useMemo(
    () => effectiveRange(tasks, visibleRange, storeEvents),
    [tasks, visibleRange, storeEvents],
  );
  const [editing, setEditingId] = useEditingTask();
  useOnLock(() => setEditingId(null));

  const frameRef = useRef<HTMLDivElement>(null);
  const ganttRef = useRef<XGanttReactRef>(null);
  const instanceOf = useCallback(() => ganttRef.current?.getInstance() ?? undefined, []);
  const pointer = usePointer();
  const { fitRows, timelineWidth } = useFrameSize(frameRef, rowHeight);
  // How the timeline counts (days, weeks, months) and how wide a day is, from the zoom. Kept while
  // the width of a day stays the same (#65): a resize then changes nothing in the chart's options,
  // which would draw the whole chart anew; the chart fits its canvas to the new size by itself.
  const perDay = dayWidth(zoom, timelineWidth);
  const scale = useMemo(() => scaleFor(perDay), [perDay]);
  const data = useMemo(
    () => [
      // The Events row is the first row of the chart; without it the tasks start there.
      ...(showEvents ? [eventsLaneRow()] : []),
      ...taskRows,
      ...fillerRows(fitRows - tasks.length - (showEvents ? 2 : 1)),
      endMarker(range.endTime),
    ],
    [showEvents, taskRows, fitRows, tasks.length, range.endTime],
  );
  const cells = useCellHost(taskRows, showEvents);

  const ready = tasksProp ? true : status === 'ready' && tasksProjectId === selectedProjectId;
  const { jumpToToday } = useTimelineNavigation({
    ganttRef,
    frameRef,
    instanceOf,
    range,
    visibleRange,
    pixelsPerDay: scale.pixelsPerDay,
    ready,
    selectedProjectId,
  });
  useLiveCursorAnchors(frameRef, instanceOf);
  const { expanded, toggleExpanded } = useFullscreenPanel();
  const { startPan, startTouchPan } = useGridPan(instanceOf);
  const chartEvents = useChartEvents({
    tasksProp,
    selectedProjectId,
    frameRef,
    instanceOf,
    showEvents,
    storeEvents,
  });
  const linking = useLinkSelection({ tasks, dependencies, colors, instanceOf, pointer });
  const selection = useBarSelection({
    instanceOf,
    clearLinks: linking.clearLinks,
    justSelectedLink: linking.justSelectedLink,
    startPan,
    setEditingId,
  });
  const { noteTouch, doubleTap } = useDoubleTap(setEditingId);
  const menus = useChartMenus({ instanceOf, tasksProp });
  const rows = useRowOrder({ taskRows, data, instanceOf, frameRef });
  const { guideRef, onMove } = useBarDrag({
    instanceOf,
    frameRef,
    reordering: rows.reordering,
    reloadFromStore: rows.reloadFromStore,
  });
  const options = useChartOptions({
    ...{ data, tasks, dependencies, links: linking.links, scale, colors, cells },
    rangeStart: range.startTime,
    ...{ rowHeight, half, locked, setEditingId, checkedRef: selection.checkedRef },
    ...{ eventsCount: chartEvents.eventsCount, addEvent: chartEvents.addEvent },
    ...{ instanceOf, frameRef, pointer },
  });
  useChartLibraryFixes(options, instanceOf);

  // The library binds its handlers once, when it mounts: each is a stable function that runs the
  // latest one, so none can go stale whatever it comes to depend on.
  const library = {
    onClickSlider: useStableHandler(selection.onClickSlider),
    onDoubleClickSlider: useStableHandler(selection.openEditor),
    onContextMenuSlider: useStableHandler(menus.openTaskMenu),
    onContextMenuRow: useStableHandler(menus.onContextMenuRow),
    onDragRow: useStableHandler(rows.onDragRow),
    onEnterSlider: useStableHandler(selection.onEnterSlider),
    onHoverSlider: useStableHandler(selection.onHoverSlider),
    onLeaveSlider: useStableHandler(selection.onLeaveSlider),
    onMove: useStableHandler(onMove),
    onCreateLink: useStableHandler(linking.onCreateLink),
    onSelectLink: useStableHandler(linking.onSelectLink),
    onContextMenuLink: useStableHandler(linking.onContextMenuLink),
    onError: useStableHandler(linking.onChartError),
  };

  const message = !(tasksProp || selectedProjectId)
    ? { title: 'No project selected', hint: 'Select a project to see its timeline.' }
    : status === 'loading'
      ? { title: 'Loading tasks…', hint: '' }
      : status === 'error' && !tasksProp
        ? { title: "Couldn't load the tasks", hint: 'Check your connection and try again.' }
        : !canEdit
          ? { title: 'This chart is empty', hint: 'Nothing has been planned here yet.' }
          : {
              title: 'Your chart is empty',
              hint: 'Add your first task above to start building the timeline.',
            };
  const failed = status === 'error' && !tasksProp && !!selectedProjectId;

  return (
    <section
      aria-label="Chart"
      data-cursor-anchor="card:chart"
      // Full screen sits under menus (200), dialogs (300), popovers and tooltips.
      className={`flex min-h-80 flex-1 flex-col overflow-hidden bg-card ${
        expanded ? 'fixed inset-0 z-[100]' : 'relative rounded-xl border border-line shadow-card'
      }`}
    >
      <ChartControlBar onJumpToToday={jumpToToday} granularity={scale.granularity} />
      <div
        ref={frameRef}
        aria-label="Timeline"
        data-rows={half ? 'half' : 'full'}
        // The divider with the list's collapse arrow has nothing to divide on a phone.
        className="relative min-h-72 flex-1 touch-none max-md:[&_.x-gantt-middle-resize-line]:hidden"
        onTouchStartCapture={(event) => {
          noteTouch(event);
          startTouchPan(event);
        }}
        onTouchEnd={doubleTap}
        onMouseDownCapture={selection.rememberPress}
        onMouseMoveCapture={selection.holdBadgePriority}
        onClickCapture={(event) => selection.clickBadge(event, 'click')}
        onContextMenuCapture={(event) => selection.clickBadge(event, 'contextmenu')}
        onMouseLeave={clearBadgeHover}
        onClick={selection.clearOnEmptyClick}
      >
        {showEvents && (
          <EventBands
            layout={chartEvents.eventLayout}
            events={chartEvents.events}
            headerHeight={HEADER_HEIGHT}
          />
        )}
        <XGanttReact
          key={rows.chartEpoch}
          ref={ganttRef}
          options={options}
          style={{ position: 'absolute', inset: 0 }}
          {...library}
        />
        {/* The snap guide: a line where a dragged bar's edge meets another task's (see useBarDrag). */}
        <div
          ref={guideRef}
          aria-hidden
          className="pointer-events-none absolute z-[6] hidden w-0 border-l-2 border-dashed border-accent"
        />
        {showEvents && (
          <EventStrip
            layout={chartEvents.eventLayout}
            events={chartEvents.events}
            headerHeight={HEADER_HEIGHT}
            rowHeight={rowHeight}
            locked={locked}
            instanceOf={instanceOf}
            onCreate={chartEvents.addEvent}
            onEdit={(event) => chartEvents.setEventDialog({ event })}
            onDraft={chartEvents.setEventDraft}
            onCommit={(draft) => void chartEvents.commitEventDates(draft)}
          />
        )}
        {taskRows.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1 px-4 text-center">
            <p className="text-lead font-semibold text-ink">{message.title}</p>
            {message.hint && <p className="text-body text-ink-muted">{message.hint}</p>}
            {failed && (
              <button
                type="button"
                className="pointer-events-auto mt-2 btn btn-secondary btn-sm"
                onClick={() =>
                  selectedProjectId && void useAppStore.getState().fetchTasks(selectedProjectId)
                }
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>

      <div className="absolute right-5 bottom-8 z-10">
        <Tooltip content={expanded ? 'Exit full screen' : 'Full screen'} side="left">
          <button
            type="button"
            aria-label={expanded ? 'Exit full screen' : 'Show the chart full screen'}
            aria-pressed={expanded}
            onClick={toggleExpanded}
            className="grid size-10 place-items-center rounded-full bg-ink text-card shadow-card transition-opacity hover:opacity-85 [&>svg]:size-5"
          >
            {expanded ? <ExitFullscreenIcon /> : <FullscreenIcon />}
          </button>
        </Tooltip>
      </div>

      <ChartTooltip />
      <ChartDialogs
        tasks={tasks}
        dependencies={dependencies}
        linkControl={linking.linkControl}
        onCloseLinkControl={linking.closeLinkControl}
        linkNotice={linking.linkNotice}
        onCloseLinkNotice={linking.closeLinkNotice}
        refuse={linking.refuse}
        eventDialog={chartEvents.eventDialog}
        onCloseEventDialog={() => chartEvents.setEventDialog(null)}
        editing={editing}
        setEditingId={setEditingId}
        menus={menus}
      />
    </section>
  );
}
