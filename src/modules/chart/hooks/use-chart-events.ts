import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import type { ProjectEvent } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import type { EventDraft } from '../components/EventLayer';
import { useEventLayout } from '../lib/layout/event-layout';
import { useOnLock } from './use-on-lock';

/** No events: what the layout is given while the Events row is hidden. */
const NO_EVENTS: readonly ProjectEvent[] = [];

interface ChartEvents {
  /** Set when the chart draws given tasks (showcase, tests), not the selected project's. */
  tasksProp: unknown;
  selectedProjectId: string | null;
  frameRef: RefObject<HTMLDivElement | null>;
  instanceOf: () => unknown;
  /** The toolbar's Events switch: off takes the Events row (and its bars and bands) away. */
  showEvents: boolean;
  storeEvents: readonly ProjectEvent[];
}

/**
 * The project's events on the chart: loaded with the project, drawn as a lane of bars on the first
 * row and a tint down the chart, an edge dragged to new dates, and the dialog that edits one.
 */
export function useChartEvents({
  tasksProp,
  selectedProjectId,
  frameRef,
  instanceOf,
  showEvents,
  storeEvents,
}: ChartEvents) {
  // While an edge of an event is dragged, the event has the dates under the pointer. Only what is
  // drawn follows it; the chart's own range waits for the saved dates.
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
  useOnLock(() => setEventDialog(null));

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
  // The drag of an event's edge ended on new dates: save them, then drop the draft (the saved
  // event is in the store by then, so the bar does not jump back for a moment).
  const commitEventDates = async (draft: EventDraft) => {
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
  };

  return {
    events,
    eventLayout,
    eventsCount: storeEvents.length,
    eventDialog,
    setEventDialog,
    addEvent,
    setEventDraft,
    commitEventDates,
  };
}
