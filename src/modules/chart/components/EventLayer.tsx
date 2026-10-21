import { DAY_MS } from '../../../shared/utils/date';
import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { ProjectEvent } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import Tooltip from '../../../shared/ui/components/Tooltip';
import { PlusIcon } from '../../../shared/icons/icons';
import { addDaysIso, dayAtLeft, leftOfDay, scrollOf } from '../lib/layout/chart-axis';
import { scrollLeftOf, scrollToPosition, scrollTopOf } from '../lib/interactions/chart-scroll';
import type { EventLayout } from '../lib/layout/event-layout';
import { formatDay } from '../../../shared/utils/date';

// The project's events on the chart. They are HTML laid over the chart's canvas, not shapes in it,
// so they are real buttons (focus, tooltips, clicks) and take the page's fonts and colors. Three
// parts share one EventLayout (see event-layout.ts), the pixel positions worked out from the
// chart's own time axis:
//   - bands: a faint tint of the event's color over its days, down the whole chart, under the canvas
//   - the strip: the events' bars on the first row of the chart (the "Events" lane), and the lane
//     itself, which makes a new event where it is clicked
//   - the lane's label in the task list on the left

/** The covered days, for a tooltip: "Oct 5, 2026 – Oct 12, 2026". */
const describe = (event: ProjectEvent) =>
  event.startDate.slice(0, 10) === event.endDate.slice(0, 10)
    ? formatDay(event.startDate)
    : `${formatDay(event.startDate)} – ${formatDay(event.endDate)}`;

/** White on a dark color, dark on a light one. */
function textOn(color: string): string {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!hex) return '#ffffff';
  const [r, g, b] = [hex[1]!, hex[2]!, hex[3]!].map((part) => parseInt(part, 16));
  return 0.299 * r! + 0.587 * g! + 0.114 * b! < 150 ? '#ffffff' : '#111827';
}

/** Events that overlap go on separate lines of the lane; the others share the first. */
function packLines(events: readonly ProjectEvent[]) {
  const ends: string[] = [];
  const line: Record<string, number> = {};
  // The dates are compared as days: a saved event has a timestamp, one being dragged a plain day.
  const dayOf = (date: string) => date.slice(0, 10);
  for (const event of [...events].sort((a, b) =>
    dayOf(a.startDate).localeCompare(dayOf(b.startDate)),
  )) {
    const free = ends.findIndex((end) => end < dayOf(event.startDate));
    const index = free < 0 ? ends.length : free;
    ends[index] = dayOf(event.endDate);
    line[event.id] = index;
  }
  return { line, count: Math.max(1, ends.length) };
}

/** Moves with the chart's horizontal scroll, which the layout hook writes to the frame (--ev-x). */
const SCROLLED_X = { transform: 'translateX(calc(var(--ev-x, 0) * -1px))' };

interface BandsProps {
  layout: EventLayout | null;
  events: readonly ProjectEvent[];
  headerHeight: number;
}

/** The faint colored stripe over an event's days, from the first row down. It sits under the canvas. */
export function EventBands({ layout, events, headerHeight }: BandsProps) {
  if (!layout) return null;
  const { chart } = layout;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute overflow-hidden"
      style={{
        left: chart.left,
        top: chart.top + headerHeight,
        width: chart.width,
        height: Math.max(0, chart.height - headerHeight),
      }}
    >
      <div className="absolute inset-0 will-change-transform" style={SCROLLED_X}>
        {events.map((event) => {
          const box = layout.boxes[event.id];
          if (!box) return null;
          return (
            <div
              key={event.id}
              className="absolute inset-y-0"
              style={{
                left: box.left,
                width: box.width,
                backgroundColor: `color-mix(in srgb, ${event.color} 13%, transparent)`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

interface StripProps {
  layout: EventLayout | null;
  events: readonly ProjectEvent[];
  headerHeight: number;
  rowHeight: number;
  /** The chart, to turn a click into a day. */
  instanceOf: () => unknown;
  onCreate: (day: string) => void;
  onEdit: (event: ProjectEvent) => void;
  /** While an edge is dragged: the dates the event would have now; null when the drag is over. */
  onDraft: (draft: EventDraft | null) => void;
  /** The drag ended on new dates: save them. */
  onCommit: (draft: EventDraft) => void;
  /** The chart is locked: the events only show (no drag, no editor, no new event on a click). */
  locked?: boolean;
}

/** The dates an event has while one of its edges is being dragged. */
export interface EventDraft {
  id: string;
  startDate: string;
  endDate: string;
}

/** The width of the grip on each end of an event's bar. */
const GRIP = 8;
/** How far the pointer has to move, in pixels, before a press on a bar is a drag and not a click. */
const DRAG_THRESHOLD = 4;
const dayDiff = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** The first row of the chart: the events' bars, and a lane that makes an event where it is clicked. */
export function EventStrip({
  layout,
  events,
  headerHeight,
  rowHeight,
  instanceOf,
  onCreate,
  onEdit,
  onDraft,
  onCommit,
  locked = false,
}: StripProps) {
  // The event's own dates when its drag began, to tell a real change from a click on the grip.
  const dragFrom = useRef<{ startDate: string; endDate: string } | null>(null);
  // The dates last shown while an edge is dragged: a move that keeps them sends nothing (#66), as
  // a new draft re-renders the chart twice (the board, then the events' layout).
  const shownDraft = useRef<{ startDate: string; endDate: string } | null>(null);
  // A press on the bar itself (not a grip): dragging it moves the whole event, the same number of
  // days at both ends. Without moving it is a click, and opens the editor.
  const bodyDrag = useRef<{
    x0: number;
    first: string;
    last: string;
    startLeft: number;
    half: number;
    moved: boolean;
    delta: number;
  } | null>(null);
  const suppressClick = useRef(false);
  // The lane sits over the chart, so the chart never sees the wheel there: pass it on (Shift turns
  // the wheel sideways, as it does in the chart itself).
  const passWheelOn = useCallback(
    (strip: HTMLElement | null) => {
      if (!strip) return;
      const onWheel = (wheel: WheelEvent) => {
        const instance = instanceOf();
        if (!instance) return;
        wheel.preventDefault();
        const sideways = wheel.shiftKey && wheel.deltaX === 0;
        scrollToPosition(instance, {
          x: scrollLeftOf(instance) + (sideways ? wheel.deltaY : wheel.deltaX),
          y: scrollTopOf(instance) + (sideways ? 0 : wheel.deltaY),
        });
      };
      strip.addEventListener('wheel', onWheel, { passive: false });
      return () => strip.removeEventListener('wheel', onWheel);
    },
    [instanceOf],
  );
  if (!layout) return null;
  const { chart } = layout;
  const { line, count } = packLines(events);
  const barHeight = Math.min(26, Math.floor((rowHeight - 8 - (count - 1) * 2) / count));

  // Dragging an edge: the day boundary nearest to the pointer becomes the new start (left edge) or
  // the end of the day before it (right edge), so the bar always covers whole days, and the start
  // never passes the end.
  const draftAt = (
    event: ProjectEvent,
    edge: 'start' | 'end',
    drag: ReactPointerEvent<HTMLElement>,
  ): EventDraft | null => {
    const strip = drag.currentTarget.closest<HTMLElement>('[data-event-strip]');
    const instance = instanceOf();
    const first = event.startDate.slice(0, 10);
    const last = event.endDate.slice(0, 10);
    const dayStart = leftOfDay(instance, first);
    const nextDayStart = leftOfDay(instance, addDaysIso(first, 1));
    if (!strip || dayStart === undefined || nextDayStart === undefined) return null;
    const x = drag.clientX - strip.getBoundingClientRect().left;
    const boundary = dayAtLeft(instance, scrollOf(instance).x + x + (nextDayStart - dayStart) / 2);
    if (!boundary) return null;
    if (edge === 'start') {
      return { id: event.id, startDate: boundary > last ? last : boundary, endDate: last };
    }
    const end = addDaysIso(boundary, -1);
    return { id: event.id, startDate: first, endDate: end < first ? first : end };
  };

  const gripHandlers = (event: ProjectEvent, edge: 'start' | 'end') => ({
    onPointerDown: (drag: ReactPointerEvent<HTMLElement>) => {
      if (drag.button !== 0) return;
      drag.stopPropagation();
      drag.currentTarget.setPointerCapture(drag.pointerId);
      dragFrom.current = {
        startDate: event.startDate.slice(0, 10),
        endDate: event.endDate.slice(0, 10),
      };
      shownDraft.current = dragFrom.current;
    },
    onPointerMove: (drag: ReactPointerEvent<HTMLElement>) => {
      if (!dragFrom.current) return;
      const draft = draftAt(event, edge, drag);
      const shown = shownDraft.current;
      if (!draft || (draft.startDate === shown?.startDate && draft.endDate === shown.endDate)) {
        return;
      }
      shownDraft.current = draft;
      onDraft(draft);
    },
    onPointerUp: (drag: ReactPointerEvent<HTMLElement>) => {
      const from = dragFrom.current;
      dragFrom.current = null;
      shownDraft.current = null;
      if (!from) return;
      drag.currentTarget.releasePointerCapture(drag.pointerId);
      const draft = draftAt(event, edge, drag);
      if (draft && (draft.startDate !== from.startDate || draft.endDate !== from.endDate)) {
        onCommit(draft);
      } else {
        onDraft(null);
      }
    },
    onPointerCancel: () => {
      dragFrom.current = null;
      shownDraft.current = null;
      onDraft(null);
    },
    // A click on a grip is the end of a drag, not a click on the bar: it does not open the editor.
    onClick: (click: { stopPropagation: () => void }) => click.stopPropagation(),
  });
  const gripWidth = (width: number) => Math.min(GRIP, Math.floor(width / 3));

  // The pointer's move, in days: the day under the bar's first edge, once shifted by the pointer's
  // distance (and half a day, so the bar goes to the nearest day), tells how many days to move it.
  const bodyHandlers = (event: ProjectEvent) => {
    const draftFor = (first: string, last: string, delta: number): EventDraft => ({
      id: event.id,
      startDate: addDaysIso(first, delta),
      endDate: addDaysIso(last, delta),
    });
    return {
      onPointerDown: (down: ReactPointerEvent<HTMLElement>) => {
        if (down.button !== 0) return;
        // A new press: any click left over from the last drag is forgotten.
        suppressClick.current = false;
        const instance = instanceOf();
        const first = event.startDate.slice(0, 10);
        const last = event.endDate.slice(0, 10);
        const startLeft = leftOfDay(instance, first);
        const nextLeft = leftOfDay(instance, addDaysIso(first, 1));
        if (startLeft === undefined || nextLeft === undefined) return;
        down.currentTarget.setPointerCapture(down.pointerId);
        bodyDrag.current = {
          x0: down.clientX,
          first,
          last,
          startLeft,
          half: (nextLeft - startLeft) / 2,
          moved: false,
          delta: 0,
        };
      },
      onPointerMove: (move: ReactPointerEvent<HTMLElement>) => {
        const drag = bodyDrag.current;
        if (!drag) return;
        const dx = move.clientX - drag.x0;
        if (!drag.moved && Math.abs(dx) < DRAG_THRESHOLD) return;
        drag.moved = true;
        const day = dayAtLeft(instanceOf(), drag.startLeft + dx + drag.half);
        if (!day) return;
        const delta = dayDiff(drag.first, day);
        if (delta === drag.delta) return;
        drag.delta = delta;
        onDraft(draftFor(drag.first, drag.last, delta));
      },
      onPointerUp: (up: ReactPointerEvent<HTMLElement>) => {
        const drag = bodyDrag.current;
        bodyDrag.current = null;
        if (!drag) return;
        if (up.currentTarget.hasPointerCapture(up.pointerId)) {
          up.currentTarget.releasePointerCapture(up.pointerId);
        }
        // Not moved: it was a click, and the button's own click handler opens the editor.
        if (!drag.moved) return;
        // The click that follows the end of a drag is not a click on the bar.
        suppressClick.current = true;
        if (drag.delta === 0) onDraft(null);
        else onCommit(draftFor(drag.first, drag.last, drag.delta));
      },
      onPointerCancel: () => {
        if (bodyDrag.current?.moved) onDraft(null);
        bodyDrag.current = null;
      },
    };
  };

  return (
    <div
      ref={passWheelOn}
      data-event-strip
      className="pointer-events-none absolute z-10 overflow-hidden"
      style={{
        left: chart.left,
        top: chart.top + headerHeight,
        width: chart.width,
        height: Math.max(0, chart.height - headerHeight),
      }}
    >
      {/* The lane is the row of the chart that moves with the rows when they scroll. */}
      <div
        role="presentation"
        aria-label="Events"
        title={locked ? undefined : 'Click a day to add an event'}
        className={`pointer-events-auto absolute inset-x-0 ${
          locked ? '' : 'cursor-copy hover:bg-accent-soft/40'
        }`}
        style={{ top: 'calc(var(--ev-y, 0) * -1px)', height: rowHeight }}
        onClick={(click) => {
          // A click on a bar is the bar's; this is a click on the empty lane.
          if (locked || click.target !== click.currentTarget) return;
          const day = dayAtLeft(instanceOf(), scrollOf(instanceOf()).x + click.nativeEvent.offsetX);
          if (day) onCreate(day);
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 will-change-transform"
          style={SCROLLED_X}
        >
          {events.map((event) => {
            const box = layout.boxes[event.id];
            if (!box) return null;
            return (
              <Tooltip key={event.id} content={`${event.name} · ${describe(event)}`} side="bottom">
                <button
                  type="button"
                  aria-label={`Event ${event.name}, ${describe(event)}`}
                  className={`pointer-events-auto absolute flex touch-none items-center overflow-hidden rounded-md px-2 text-left leading-none font-semibold shadow-sm select-none ${
                    locked
                      ? 'cursor-default'
                      : 'cursor-grab hover:brightness-95 active:cursor-grabbing'
                  }`}
                  style={{
                    left: box.left,
                    width: box.width,
                    top: 4 + (line[event.id] ?? 0) * (barHeight + 2),
                    height: barHeight,
                    backgroundColor: event.color,
                    color: textOn(event.color),
                    fontSize: barHeight >= 18 ? 11 : 10,
                  }}
                  {...(locked ? {} : bodyHandlers(event))}
                  onClick={(click) => {
                    click.stopPropagation();
                    if (locked) return;
                    if (suppressClick.current) {
                      suppressClick.current = false;
                      return;
                    }
                    onEdit(event);
                  }}
                >
                  {/* On a crowded lane the bars are too thin for text; the tooltip names them. */}
                  {barHeight >= 14 && (
                    <span className="min-w-0 flex-1 truncate text-center">{event.name}</span>
                  )}
                  {/* The two ends are grips: drag one to change the first or the last day. */}
                  {!locked && (
                    <>
                      <span
                        role="presentation"
                        className="absolute inset-y-0 left-0 cursor-ew-resize touch-none hover:bg-black/20"
                        style={{ width: gripWidth(box.width) }}
                        {...gripHandlers(event, 'start')}
                      />
                      <span
                        role="presentation"
                        className="absolute inset-y-0 right-0 cursor-ew-resize touch-none hover:bg-black/20"
                        style={{ width: gripWidth(box.width) }}
                        {...gripHandlers(event, 'end')}
                      />
                    </>
                  )}
                </button>
              </Tooltip>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The "Events" row in the task list on the left: its name, and a button to add an event. */
export function EventsLaneLabel({
  count,
  onAdd,
  locked = false,
  compact = false,
}: {
  count: number;
  onAdd: () => void;
  /** The chart is locked: no "add" button. */
  locked?: boolean;
  /** Half-height rows: smaller text. */
  compact?: boolean;
}) {
  // Loading the events failed: a button to try again (and no add, which might duplicate one).
  // Read here, not passed in: the chart's options don't change (and rebuild it) for it.
  const failed = useAppStore((state) => state.eventsFailed);
  const retry = () => {
    const { eventsProjectId, fetchEvents } = useAppStore.getState();
    if (eventsProjectId) void fetchEvents(eventsProjectId);
  };
  return (
    <div className="flex h-full items-center gap-2 px-3">
      <span className={`font-semibold text-ink ${compact ? 'text-caption' : 'text-body'}`}>
        Events
      </span>
      {count > 0 && (
        <span className={`badge tabular-nums badge-sm badge-neutral ${compact ? 'py-0' : ''}`}>
          {count}
        </span>
      )}
      {failed && (
        <button
          type="button"
          className={`ml-auto btn btn-secondary btn-sm ${compact ? 'min-h-0! px-2! py-0! text-caption' : ''}`}
          title="The events couldn't be loaded"
          onClick={retry}
        >
          Retry
        </button>
      )}
      {!locked && !failed && (
        <Tooltip content="Add an event" side="right">
          <button
            type="button"
            aria-label="Add an event"
            className={`ml-auto btn btn-sm btn-ghost btn-icon ${compact ? 'size-5! min-h-0! p-0!' : ''}`}
            onClick={onAdd}
          >
            <PlusIcon />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
