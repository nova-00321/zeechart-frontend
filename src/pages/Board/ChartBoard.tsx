import { XGanttReact, type ILink, type IOptions, type XGanttReactRef } from '@xpyjs/gantt-react';
import '@xpyjs/gantt-react/style.css';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Dependency, DependencyType, ProjectEvent, Task } from '../../api/types';
import { toIsoDate } from '../../components/ui/calendar';
import { useAppStore } from '../../store/app-store';
import Tooltip from '../../components/ui/Tooltip';
import { toast } from '../../store/toast-store';
import { ExitFullscreenIcon, FullscreenIcon } from '../TokenSample/icons';
import { setTableCollapsed } from './chart-axis';
import {
  buildChartData,
  endMarker,
  EVENTS_LANE_ID,
  eventsLaneRow,
  fillerRows,
  isEventsLane,
  isFiller,
  type ChartItem,
} from './chart-data';
import { createCellHost } from './chart-cell-host';
import { stopDragEndAxisWidening } from './chart-dragend';
import {
  axisDateOf,
  dateInCenter,
  isEmptyGrid,
  layoutNow,
  scrollDateToCenter,
  scrollLeftOf,
  scrollToPosition,
  scrollToX,
  scrollTopOf,
  stopTodayBounce,
  type AxisDate,
} from './chart-scroll';
import { effectiveRange, rangeIncluding, scaleFor } from './chart-view';
import {
  barLabels,
  clearBadgeHover,
  clearLinkSelection,
  installChartPatches,
  actOnBadge,
  isOverBadge,
  LINK_WIDTH,
  linkLags,
  onChartDraw,
  updateBadgeHover,
} from './chart-konva';
import { useChartColors, withAlpha } from './chart-colors';
import ChartControlBar from './ChartControlBar';
import { EventBands, EventsLaneLabel, EventStrip, type EventDraft } from './EventLayer';
import { useEventLayout } from './event-layout';
import EventModal from './EventModal';
import { chartHover } from './chart-hover';
import ChartTooltip from './ChartTooltip';
import { isLinkBroken } from './dependency-format';
import EditTaskModal from './EditTaskModal';
import LinkControl from './LinkControl';
import LinkNotice, { type LinkNoticeState } from './LinkNotice';
import TaskRow from './TaskRow';
import { PHONE_QUERY, useMediaQuery } from './use-media-query';

// Row height of the chart. A row of the left table and its bar share it, so they always line up.
const ROW_HEIGHT = 44;
const HEADER_HEIGHT = 48;
/** No events: what the layout is given while the Events row is hidden. */
const NO_EVENTS: readonly ProjectEvent[] = [];
const TABLE_WIDTH = 380;

/** How much of the chart's width the task list takes: none on a phone, where it is hidden. */
const tableWidth = () => (window.matchMedia(PHONE_QUERY).matches ? 0 : TABLE_WIDTH);

const noop = () => undefined;

// Rounded links, the lag badge and the names on the bars (see chart-konva.ts).
installChartPatches();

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
  /** Links to draw instead of the selected project's. */
  dependencies?: readonly Dependency[];
}

// The timeline: a date header on top, the task list on the left (our TaskRow, in the chart's own
// table so that it scrolls with the bars), and on the right the grid with a vertical line per day
// or week, a horizontal divider per row, weekend shading, a red line for today, and each task's
// bar. The grid and the today line are drawn whether or not there are tasks. The chart itself is
// @xpyjs/gantt-react; this component feeds it the store's tasks and the app's colors.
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
  // `syncKey` forces new rows (and so a repaint from the stored dates) after a drag was dropped.
  const [syncKey, setSyncKey] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const taskRows = useMemo(() => buildChartData(tasks), [tasks, syncKey]);
  // Which task is under which group. The chart updates its data in place, but its index of tasks
  // goes stale when a task changes parent (grouping, ungrouping): a bar dragged afterwards is no
  // longer found, so its move can't be read. A new tree shape builds a fresh chart instead. Only
  // the groups and the tasks inside them are in the key: adding, deleting or duplicating a plain
  // task changes no parent, so it updates in place and the view stays where it is.
  const treeKey = useMemo(
    () =>
      tasks
        .filter((task) => task.parentId || task.type === 'group')
        .map((task) => `${task.id}:${task.parentId ?? ''}:${task.type}`)
        .join('|'),
    [tasks],
  );
  // The view comes from the store (the toolbar changes it): how far the timeline is zoomed, and
  // the days it covers when the user has chosen them.
  const zoom = useAppStore((state) => state.zoom);
  const visibleRange = useAppStore((state) => state.visibleRange);
  // The project's events: a lane of bars on the first row, and a tint down the chart.
  const storeEvents = useAppStore((state) => state.events);
  // The toolbar's Events switch: off takes the Events row (and its bars and bands) away.
  const showEvents = useAppStore((state) => state.showEvents);
  const range = useMemo(
    () => effectiveRange(tasks, visibleRange, storeEvents),
    [tasks, visibleRange, storeEvents],
  );
  // While an edge of an event is dragged, the event has the dates under the pointer. Only what is
  // drawn follows it; the chart's own range (above) waits for the saved dates.
  const [eventDraft, setEventDraft] = useState<EventDraft | null>(null);
  const events = useMemo(
    () =>
      eventDraft
        ? storeEvents.map((event) =>
            event.id === eventDraft.id
              ? { ...event, startDate: eventDraft.startDate, endDate: eventDraft.endDate }
              : event,
          )
        : storeEvents,
    [storeEvents, eventDraft],
  );
  // The event being edited (or the day a new one starts on); null while the dialog is closed.
  const [eventDialog, setEventDialog] = useState<{ event?: ProjectEvent; start?: string } | null>(
    null,
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = tasks.find((task) => task.id === editingId);

  // How many rows fit in the chart. Empty rows are added after the tasks up to that many, so the
  // grid reaches the bottom instead of stopping under the last task.
  const frameRef = useRef<HTMLDivElement>(null);
  const [fitRows, setFitRows] = useState(0);
  // The width the timeline has beside the task list; the most zoomed-out view fits a year in it.
  const [timelineWidth, setTimelineWidth] = useState(0);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => {
      setFitRows(Math.ceil((frame.clientHeight - HEADER_HEIGHT) / ROW_HEIGHT));
      setTimelineWidth(frame.clientWidth - tableWidth());
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    // Going to or from a phone width hides or shows the list, and the frame itself may not resize.
    const phone = window.matchMedia(PHONE_QUERY);
    phone.addEventListener('change', measure);
    return () => {
      observer.disconnect();
      phone.removeEventListener('change', measure);
    };
  }, []);
  // How the timeline counts (days, weeks, months) and how wide a day is, from the zoom.
  const scale = useMemo(() => scaleFor(zoom, timelineWidth), [zoom, timelineWidth]);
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
    if (showEvents) ids.add(EVENTS_LANE_ID);
    cells.retain(ids);
  }, [cells, taskRows, showEvents]);
  useEffect(() => () => cells.destroy(), [cells]);

  // Bring today into view when a project's tasks have arrived (not before: the chart is still the
  // empty one, and it is rebuilt when they come). Once per project.
  const ganttRef = useRef<XGanttReactRef>(null);
  const jumpedFor = useRef<string | null>(null);
  const jumpTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ready = tasksProp ? true : status === 'ready' && tasksProjectId === selectedProjectId;
  useEffect(() => {
    const project = selectedProjectId ?? '';
    if (!ready || jumpedFor.current === project) return;
    jumpedFor.current = project;
    jumpTimer.current = setTimeout(() => ganttRef.current?.jumpTo(), 100);
  }, [ready, selectedProjectId]);
  useEffect(() => () => clearTimeout(jumpTimer.current), []);

  // --- Full screen -------------------------------------------------------------------------------
  // The chart panel covers the whole window, and the browser goes full screen with it (Esc leaves
  // both). The panel is laid over the page and not itself made the full-screen element: the date
  // picker, tooltips and dialogs are drawn on the page body, and a full-screen element hides them.
  const [expanded, setExpanded] = useState(false);
  const toggleExpanded = () => {
    if (expanded) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      setExpanded(false);
    } else {
      // Without full screen (refused, or not supported) the panel still fills the window.
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
      setExpanded(true);
    }
  };
  useEffect(() => {
    if (!expanded) return;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setExpanded(false);
    };
    const onKey = (event: KeyboardEvent) => {
      // When the browser is not full screen it does not take Esc itself, so the panel does.
      if (event.key === 'Escape' && !document.fullscreenElement && !event.defaultPrevented) {
        setExpanded(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [expanded]);

  // --- Zoom, range, today and panning ---------------------------------------------------------
  const viewportWidth = useCallback(() => (frameRef.current?.clientWidth ?? 0) - tableWidth(), []);
  const instanceOf = useCallback(() => ganttRef.current?.getInstance() ?? undefined, []);

  // Zooming keeps the day in the middle of the view in the middle. It is read the moment the zoom
  // changes (before the chart is laid out again) and put back once the new scale is in place.
  const centerBeforeZoom = useRef<AxisDate | undefined>(undefined);
  useEffect(
    () =>
      useAppStore.subscribe((state, previous) => {
        if (state.zoom !== previous.zoom) {
          centerBeforeZoom.current = dateInCenter(instanceOf(), viewportWidth());
        }
      }),
    [instanceOf, viewportWidth],
  );
  useEffect(() => {
    const date = centerBeforeZoom.current;
    if (!date) return;
    centerBeforeZoom.current = undefined;
    // The chart has the new scale by now; lay it out, then scroll to where that day is.
    layoutNow(instanceOf());
    scrollDateToCenter(instanceOf(), date, viewportWidth());
  }, [scale.pixelsPerDay, instanceOf, viewportWidth]);

  const centerOnToday = useCallback(() => {
    const today = axisDateOf(instanceOf(), toIsoDate(new Date()));
    if (today) scrollDateToCenter(instanceOf(), today, viewportWidth());
  }, [instanceOf, viewportWidth]);

  // Jump to today: scroll the view to it. When today is outside the days the timeline covers, the
  // range is made longer first and the view goes to today once the chart has it.
  const jumpAfterRange = useRef(false);
  const jumpToToday = useCallback(() => {
    const today = toIsoDate(new Date());
    if (today < range.startTime || today > range.endTime) {
      jumpAfterRange.current = true;
      useAppStore.getState().setVisibleRange(rangeIncluding(range, today));
      return;
    }
    centerOnToday();
  }, [range, centerOnToday]);

  // A new range chosen by the user (or fitted, or lengthened for today): show its beginning, or
  // today when that is why it changed. The first run is the chart opening, which has its own jump.
  const firstRange = useRef(true);
  useEffect(() => {
    if (firstRange.current) {
      firstRange.current = false;
      return;
    }
    layoutNow(instanceOf());
    if (jumpAfterRange.current) {
      jumpAfterRange.current = false;
      centerOnToday();
    } else {
      scrollToX(instanceOf(), 0);
    }
  }, [visibleRange, centerOnToday, instanceOf]);

  // Another project: its own range, not the last one's.
  const lastProject = useRef(selectedProjectId);
  useEffect(() => {
    if (lastProject.current !== selectedProjectId) {
      lastProject.current = selectedProjectId;
      useAppStore.getState().setVisibleRange(null);
    }
  }, [selectedProjectId]);

  // Panning: pressing on the empty grid and dragging scrolls the timeline, sideways and up or down. A press on a
  // bar, a link or a link dot is theirs, not a pan.
  const panFrom = useRef<{ x: number; y: number; scrollX: number; scrollY: number } | null>(null);
  useEffect(() => {
    const move = (event: MouseEvent) => {
      const from = panFrom.current;
      if (!from) return;
      // The timeline follows the pointer: dragging left or up shows what is to the right or below.
      scrollToPosition(instanceOf(), {
        x: from.scrollX - (event.clientX - from.x),
        y: from.scrollY - (event.clientY - from.y),
      });
    };
    const stop = () => {
      if (!panFrom.current) return;
      panFrom.current = null;
      document.body.style.cursor = '';
    };
    // A finger does the same. The library has no touch handling, and a touch drag sends no mouse
    // events, so without this a phone could not move the timeline (the scrollbars are hidden).
    const touchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!panFrom.current || !touch) return;
      event.preventDefault();
      move(touch as unknown as MouseEvent);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
    window.addEventListener('touchmove', touchMove, { passive: false });
    window.addEventListener('touchend', stop);
    window.addEventListener('touchcancel', stop);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
      window.removeEventListener('touchmove', touchMove);
      window.removeEventListener('touchend', stop);
      window.removeEventListener('touchcancel', stop);
      stop();
    };
  }, [instanceOf]);
  const startPan = useCallback(
    (event: React.MouseEvent) => {
      if (event.button !== 0 || (event.target as HTMLElement).tagName !== 'CANVAS') return;
      const instance = instanceOf();
      if (!instance || !isEmptyGrid(instance, event)) return;
      panFrom.current = {
        x: event.clientX,
        y: event.clientY,
        scrollX: scrollLeftOf(instance),
        scrollY: scrollTopOf(instance),
      };
      document.body.style.cursor = 'grabbing';
    },
    [instanceOf],
  );
  // One finger on the empty grid pans, as a press with the mouse does. A second finger cancels it.
  const startTouchPan = useCallback(
    (event: React.TouchEvent) => {
      const touch = event.touches[0];
      if (
        event.touches.length !== 1 ||
        !touch ||
        (event.target as HTMLElement).tagName !== 'CANVAS'
      ) {
        panFrom.current = null;
        return;
      }
      const instance = instanceOf();
      if (!instance || !isEmptyGrid(instance, touch)) return;
      panFrom.current = {
        x: touch.clientX,
        y: touch.clientY,
        scrollX: scrollLeftOf(instance),
        scrollY: scrollTopOf(instance),
      };
    },
    [instanceOf],
  );

  // --- Events -----------------------------------------------------------------------------------
  // Follow the project picker: load that project's events, or forget them when none is selected.
  useEffect(() => {
    if (tasksProp) return;
    const { fetchEvents, clearEvents } = useAppStore.getState();
    if (selectedProjectId) void fetchEvents(selectedProjectId);
    else clearEvents();
  }, [selectedProjectId, tasksProp]);
  const eventLayout = useEventLayout(frameRef, instanceOf, showEvents ? events : NO_EVENTS);
  const addEvent = useCallback((day: string) => {
    if (useAppStore.getState().selectedProjectId) setEventDialog({ start: day });
  }, []);
  const eventsCount = storeEvents.length;
  // The drag of an event's edge ended on new dates: save them, then drop the draft (the saved
  // event is in the store by then, so the bar does not jump back for a moment).
  const commitEventDates = useCallback(async (draft: EventDraft) => {
    await useAppStore
      .getState()
      .updateEvent(draft.id, { startDate: draft.startDate, endDate: draft.endDate });
    // Not another drag that began while this one was being saved.
    setEventDraft((current) =>
      current &&
      current.id === draft.id &&
      current.startDate === draft.startDate &&
      current.endDate === draft.endDate
        ? null
        : current,
    );
  }, []);

  // --- Bar interactions -----------------------------------------------------------------------
  // The chart moves and resizes bars itself (snapping to whole days, never past the other end,
  // at least one day long) and reports the result when the pointer is released.
  // The hovered bar lives in chart-hover.ts, not here: see there.
  useEffect(() => () => chartHover.set(null), []);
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
  // The selected links (a click on a line selects it) and when that last happened. A selected
  // line is drawn thicker by the chart; this puts it back to normal.
  const selectedLinks = useRef<string[]>([]);
  const lastLinkSelect = useRef(0);
  const clearLinks = useCallback(() => {
    selectedLinks.current = [];
    clearLinkSelection(ganttRef.current?.getInstance());
  }, []);

  const onClickSlider = useCallback(
    (event: MouseEvent, item: ChartItem) => {
      if (isFiller(item)) return;
      lastBarClick.current = event.timeStamp;
      clearLinks();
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
    },
    [clearLinks],
  );
  // A click on empty chart (the canvas, not the task list) clears the selection. Not a click on a
  // bar (told apart by its timestamp), and not the click that ends a drag (the pointer moved).
  const pressedAt = useRef({ x: 0, y: 0 });
  const rememberPress = useCallback(
    (event: React.MouseEvent) => {
      // A lag badge has priority over what is under it: no pan, no bar or line press.
      if (isOverBadge(event)) {
        event.stopPropagation();
        event.nativeEvent.stopPropagation();
        return;
      }
      pressedAt.current = { x: event.clientX, y: event.clientY };
      startPan(event);
    },
    [startPan],
  );
  // The pointer moving over the timeline, seen before the chart sees it. Over a lag badge the chart
  // does not get it, so the line that runs under the badge is not hovered instead of the badge's.
  const holdBadgePriority = useCallback((event: React.MouseEvent) => {
    if (updateBadgeHover(event)) {
      event.stopPropagation();
      event.nativeEvent.stopPropagation();
    }
  }, []);
  // A click or right-click on a badge is one on its link.
  const clickBadge = useCallback((event: React.MouseEvent, type: 'click' | 'contextmenu') => {
    if (!actOnBadge(event.nativeEvent, type)) return;
    event.stopPropagation();
    event.nativeEvent.stopPropagation();
    if (type === 'contextmenu') event.preventDefault();
  }, []);
  const clearOnEmptyClick = useCallback(
    (event: React.MouseEvent) => {
      if ((event.target as HTMLElement).tagName !== 'CANVAS') return;
      if (event.nativeEvent.timeStamp === lastBarClick.current) return;
      if (Math.hypot(event.clientX - pressedAt.current.x, event.clientY - pressedAt.current.y) > 4)
        return;
      // The click that selected a line reaches here too; a click anywhere else lets go of the line.
      if (performance.now() - lastLinkSelect.current > 400) clearLinks();
      const { checkedTaskIds, setCheckedTaskIds } = useAppStore.getState();
      if (checkedTaskIds.length > 0) setCheckedTaskIds([]);
    },
    [clearLinks],
  );
  // Double-click or right-click opens the editor.
  const openEditor = useCallback((event: MouseEvent, item: ChartItem) => {
    if (isFiller(item)) return;
    event.preventDefault();
    chartHover.set(null);
    setEditingId(item.id);
  }, []);
  const onEnterSlider = useCallback((event: MouseEvent, item: ChartItem) => {
    if (isFiller(item)) return;
    chartHover.set({ task: item.task, x: event.clientX, y: event.clientY });
  }, []);
  const onHoverSlider = useCallback((event: MouseEvent) => {
    chartHover.set((current) =>
      current ? { ...current, x: event.clientX, y: event.clientY } : current,
    );
  }, []);
  const onLeaveSlider = useCallback(() => chartHover.set(null), []);
  // Drag ended: the store takes the new dates now and the API is called behind the scenes. The
  // chart reports every task the drag touched (the bar, and its groups when they stretched), each
  // with its new dates in "row". If any of them can't be read the whole drag is dropped and the
  // chart goes back to the saved dates: saving the rest would store a group's new range while the
  // task that caused it keeps its old dates.
  const onMove = useCallback((changes: { row?: ChartItem; old?: { id?: string } }[]) => {
    chartHover.set(null);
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

  // --- Links (arrows between bars) -------------------------------------------------------------
  // Hovering a bar shows a dot at each end; dragging from one dot to another bar links the two
  // tasks. The chart only reports the gesture: the link is saved through the store and drawn from
  // the store's list, so the arrow appears when the API has accepted it.
  const links = useMemo(() => {
    const byId = new Map(tasks.map((task) => [task.id, task]));
    return dependencies.flatMap((link) => {
      const from = byId.get(link.fromTaskId);
      const to = byId.get(link.toTaskId);
      if (!from || !to) return [];
      return [
        {
          id: link.id,
          from: link.fromTaskId,
          to: link.toTaskId,
          type: link.type,
          // An arrow turns red when the dates no longer respect it.
          color: isLinkBroken(link, from, to) ? colors.danger : colors.muted,
        },
      ];
    });
  }, [dependencies, tasks, colors]);

  // The link being edited (opened by clicking its line, or right-clicking it) and the message
  // about a link that was refused. Both sit where the pointer was, near the line in question.
  const [linkControl, setLinkControl] = useState<{ id: string; x: number; y: number } | null>(null);
  const [linkNotice, setLinkNotice] = useState<LinkNoticeState | null>(null);
  // Where the pointer is. The chart reports a link gesture without coordinates, so the place of the
  // drop (or of the click on a line) is the last position seen.
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const track = (event: MouseEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener('mousemove', track, true);
    window.addEventListener('mousedown', track, true);
    return () => {
      window.removeEventListener('mousemove', track, true);
      window.removeEventListener('mousedown', track, true);
    };
  }, []);
  // Stable, or the notice's timer would start over on every render (each mouse move redraws).
  const closeLinkNotice = useCallback(() => setLinkNotice(null), []);
  const refuse = useCallback((title: string, message: string, at: { x: number; y: number }) => {
    setLinkNotice({ title, message, ...at });
  }, []);

  const onCreateLink = useCallback(
    (link: { from: string; to: string; type?: string }) => {
      const at = { ...pointer.current };
      setLinkNotice(null);
      void useAppStore
        .getState()
        .createDependency(link.from, link.to, link.type as DependencyType)
        .then((message) => message && refuse('Link not created.', message, at));
    },
    [refuse],
  );
  // Clicking a line selects it and opens its control; selecting nothing closes it again.
  const onSelectLink = useCallback((add: ILink | null, _cancel: unknown, all: ILink[]) => {
    lastLinkSelect.current = performance.now();
    selectedLinks.current = all.flatMap((link) => (link.id ? [link.id] : []));
    if (add?.id) setLinkControl({ id: add.id, ...pointer.current });
    else if (all.length === 0) setLinkControl(null);
  }, []);
  const onContextMenuLink = useCallback((event: MouseEvent, link: ILink) => {
    if (!link.id) return;
    event.preventDefault();
    chartHover.set(null);
    setLinkControl({ id: link.id, x: event.clientX, y: event.clientY });
  }, []);
  // The chart refuses some links itself (a loop, a duplicate, a link to the same task) before the
  // server is asked; say so in the same place as a server refusal.
  const onChartError = useCallback(
    (type: string) => {
      const reasons: Record<string, string> = {
        LINK_CYCLE: 'That link would make the tasks wait for each other.',
        LINK_EXIST: 'These two tasks are already linked.',
        LINK_SAME: 'A task cannot be linked to itself.',
        LINK_NOT_ALLOWED: 'These tasks cannot be linked this way.',
        TASK_NOT_FOUND: 'Drop the link on the edge of another task.',
        LINK_INVALID_ARG: 'The link needs two tasks.',
      };
      if (!type.startsWith('LINK_') && type !== 'TASK_NOT_FOUND') return;
      refuse('Link not created.', reasons[type] ?? 'The link is not allowed.', {
        ...pointer.current,
      });
    },
    [refuse],
  );
  // The chart is rebuilt when the tree changes (see treeKey) and the new one starts at the top left
  // with nothing selected. Where the old one was scrolled is noted after every draw; the first draw
  // of a new chart puts the view back and forgets the selected link. (On another project the jump
  // to today follows, once its tasks have arrived, so the old view does not stay.)
  useEffect(() => {
    const seen: { instance: unknown; x: number; y: number } = { instance: null, x: 0, y: 0 };
    return onChartDraw(() => {
      const instance = instanceOf();
      if (!instance) return;
      if (instance === seen.instance) {
        seen.x = scrollLeftOf(instance);
        seen.y = scrollTopOf(instance);
        return;
      }
      const rebuilt = seen.instance !== null;
      seen.instance = instance;
      if (!rebuilt) return;
      selectedLinks.current = [];
      setLinkControl(null);
      if (seen.x > 0 || seen.y > 0) scrollToPosition(instance, { x: seen.x, y: seen.y });
    });
  }, [instanceOf]);
  // Delete or Backspace removes the line that is selected.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && selectedLinks.current.length > 0) {
        clearLinks();
        setLinkControl(null);
        return;
      }
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]'))
        return;
      const ids = [...selectedLinks.current];
      if (ids.length === 0) return;
      clearLinks();
      setLinkControl(null);
      const at = { ...pointer.current };
      ids.forEach(
        (id) =>
          void useAppStore
            .getState()
            .removeDependency(id)
            .then((message) => message && refuse('Link not removed.', message, at)),
      );
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [refuse, clearLinks]);
  // What the canvas hooks draw: the lag badges and the names on the bars. Set before the chart is
  // given the same change (a layout effect runs before the chart's own update), so what it draws
  // is right the first time and no extra redraw is needed: every change here is also a change of
  // the chart's options, which makes it draw.
  useLayoutEffect(() => {
    linkLags.clear();
    for (const link of dependencies) if (link.lagDays) linkLags.set(link.id, link.lagDays);
    barLabels.names.clear();
    barLabels.colors.clear();
    for (const task of tasks) {
      barLabels.names.set(task.id, task.name);
      barLabels.colors.set(task.id, task.color);
    }
    barLabels.ink = colors.ink;
    barLabels.halo = colors.card;
  }, [dependencies, tasks, colors]);

  const controlLink = linkControl ? dependencies.find((link) => link.id === linkControl.id) : null;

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
      // Days, weeks or months, and how wide a cell is, from the zoom.
      scaleUnit: scale.scaleUnit,
      primaryColor: colors.accent,
      resize: { enabled: true },
      // Scrolling is by dragging the chart and the wheel; no scrollbars are drawn over it.
      scrollbar: { showHorizontal: false, showVertical: false },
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
              // The Events row says what it is; any other empty row only carries the grid.
              if (isEventsLane(row.data)) {
                return cells.mount(
                  EVENTS_LANE_ID,
                  <EventsLaneLabel
                    count={eventsCount}
                    onAdd={() => addEvent(toIsoDate(new Date()))}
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
          // A bar cannot be dragged past the ends of the timeline. Without this, holding a bar's edge
          // at the end made the chart add days to the timeline again and again while the view crept
          // along, and the whole timeline shook to the right. The range is changed with the date
          // range picker, or by editing the task's dates.
          lock: true,
          // The grips at the two ends are shown faintly while the pointer is over the bar.
          single: { left: true, right: true, opacity: 0.4 },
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
        move: { enabled: true },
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
          enabled: true,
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
      drag: { enabled: false },
      expand: { show: true, enabled: true },
    }),
    [data, scale, colors, cells, range, links, eventsCount, addEvent],
  );

  // The chart's drag-end handler widens its time axis for no reason, and a dropped bar jumps for a
  // moment (see chart-dragend). Wrap it once the chart has its rows; again after each new set of
  // options, in case the chart was rebuilt.
  useEffect(() => {
    stopDragEndAxisWidening(instanceOf());
  }, [options, instanceOf]);

  // The chart creates the "today" marker (and its endless bobbing) when it first draws, and again
  // if it is rebuilt: look for it for a moment after every change of options and stop it.
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(() => {
      if (stopTodayBounce(instanceOf()) || ++tries > 25) clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
  }, [options, instanceOf]);

  // On a phone the chart's task list is hidden, so the timeline has the whole width. The chart has
  // its own collapsed state for the list (what its arrow button toggles): set it to match the
  // screen after every change of options too, in case the chart starts afresh with the list open.
  const isPhone = useMediaQuery(PHONE_QUERY);
  useEffect(() => {
    setTableCollapsed(instanceOf(), isPhone);
  }, [isPhone, options, instanceOf]);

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
      // Full screen sits under menus (200), dialogs (300), popovers and tooltips.
      className={`flex min-h-80 flex-1 flex-col overflow-hidden bg-card ${
        expanded ? 'fixed inset-0 z-[100]' : 'relative rounded-xl border border-line shadow-card'
      }`}
    >
      <ChartControlBar onJumpToToday={jumpToToday} granularity={scale.granularity} />
      <div
        ref={frameRef}
        aria-label="Timeline"
        // The divider with the list's collapse arrow has nothing to divide on a phone.
        className="relative min-h-72 flex-1 touch-none max-md:[&_.x-gantt-middle-resize-line]:hidden"
        onTouchStartCapture={startTouchPan}
        onMouseDownCapture={rememberPress}
        onMouseMoveCapture={holdBadgePriority}
        onClickCapture={(event) => clickBadge(event, 'click')}
        onContextMenuCapture={(event) => clickBadge(event, 'contextmenu')}
        onMouseLeave={clearBadgeHover}
        onClick={clearOnEmptyClick}
      >
        {showEvents && (
          <EventBands layout={eventLayout} events={events} headerHeight={HEADER_HEIGHT} />
        )}
        <XGanttReact
          key={treeKey}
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
          onCreateLink={onCreateLink}
          onSelectLink={onSelectLink}
          onContextMenuLink={onContextMenuLink}
          onError={onChartError}
        />
        {showEvents && (
          <EventStrip
            layout={eventLayout}
            events={events}
            headerHeight={HEADER_HEIGHT}
            rowHeight={ROW_HEIGHT}
            instanceOf={instanceOf}
            onCreate={addEvent}
            onEdit={(event) => setEventDialog({ event })}
            onDraft={setEventDraft}
            onCommit={(draft) => void commitEventDates(draft)}
          />
        )}
        {empty && (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1 px-4 text-center">
            <p className="text-lead font-semibold text-ink">{message.title}</p>
            {message.hint && <p className="text-body text-ink-muted">{message.hint}</p>}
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
      {linkControl && controlLink && (
        <LinkControl
          key={controlLink.id}
          control={{
            link: controlLink,
            fromName: tasks.find((task) => task.id === controlLink.fromTaskId)?.name ?? '',
            toName: tasks.find((task) => task.id === controlLink.toTaskId)?.name ?? '',
            x: linkControl.x,
            y: linkControl.y,
          }}
          onClose={() => setLinkControl(null)}
          onUpdate={(patch) =>
            void useAppStore
              .getState()
              .updateDependency(controlLink.id, patch)
              .then((message) => message && refuse('Link not changed.', message, linkControl))
          }
          onRemove={() =>
            void useAppStore
              .getState()
              .removeDependency(controlLink.id)
              .then((message) => message && refuse('Link not removed.', message, linkControl))
          }
        />
      )}
      {linkNotice && <LinkNotice notice={linkNotice} onClose={closeLinkNotice} />}

      {eventDialog && (
        <EventModal
          key={eventDialog.event?.id ?? `new-${eventDialog.start}`}
          event={eventDialog.event}
          start={eventDialog.start}
          onClose={() => setEventDialog(null)}
        />
      )}
      {editing && (
        <EditTaskModal key={editing.id} task={editing} onClose={() => setEditingId(null)} />
      )}
    </section>
  );
}
