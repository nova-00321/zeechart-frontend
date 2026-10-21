import type { XGanttReactRef } from '@xpyjs/gantt-react';
import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { toIsoDate } from '../../../shared/utils/date';
import { useAppStore } from '../../../shared/store/app-store';
import type { DateSpan } from '../chart-view-slice';
import {
  axisDateOf,
  dateInCenter,
  layoutNow,
  scrollDateToCenter,
  scrollToX,
  type AxisDate,
} from '../lib/interactions/chart-scroll';
import { tableWidth } from '../lib/layout/chart-dimensions';
import { rangeIncluding } from '../lib/layout/chart-view';

interface Navigation {
  ganttRef: RefObject<XGanttReactRef | null>;
  frameRef: RefObject<HTMLDivElement | null>;
  instanceOf: () => unknown;
  /** The days the timeline covers now. */
  range: DateSpan;
  /** The days the user chose (the toolbar's range), or null. */
  visibleRange: DateSpan | null;
  /** How wide a day is: zooming changes it. */
  pixelsPerDay: number;
  /** The project's tasks have arrived (the chart they are drawn in exists). */
  ready: boolean;
  selectedProjectId: string | null;
}

/**
 * Where the timeline looks: today when a project opens, the same middle day when zooming, the start
 * of a new range (or today, when that is why it changed), and a project's own range. Answers the
 * toolbar's "Today".
 */
export function useTimelineNavigation({
  ganttRef,
  frameRef,
  instanceOf,
  range,
  visibleRange,
  pixelsPerDay,
  ready,
  selectedProjectId,
}: Navigation) {
  const viewportWidth = useCallback(
    () => (frameRef.current?.clientWidth ?? 0) - tableWidth(),
    [frameRef],
  );

  // Bring today into view when a project's tasks have arrived (not before: the chart is still the
  // empty one, and it is rebuilt when they come). Once per project: noted when the jump happens, so
  // a cleanup before it (StrictMode's second run in development, a project picked meanwhile) does
  // not leave the project marked as jumped without a jump.
  const jumpedFor = useRef<string | null>(null);
  useEffect(() => {
    const project = selectedProjectId ?? '';
    if (!ready || jumpedFor.current === project) return;
    const timer = setTimeout(() => {
      jumpedFor.current = project;
      ganttRef.current?.jumpTo();
    }, 100);
    return () => clearTimeout(timer);
  }, [ready, selectedProjectId, ganttRef]);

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
  // After every zoom change, even one that leaves the (rounded) width of a day as it was: the day
  // read above is used up then, not kept for a later resize that changes the width (#65).
  const zoom = useAppStore((state) => state.zoom);
  useEffect(() => {
    const date = centerBeforeZoom.current;
    if (!date) return;
    centerBeforeZoom.current = undefined;
    // The chart has the new scale by now; lay it out, then scroll to where that day is.
    layoutNow(instanceOf());
    scrollDateToCenter(instanceOf(), date, viewportWidth());
  }, [zoom, pixelsPerDay, instanceOf, viewportWidth]);

  const centerOnToday = useCallback(() => {
    const today = axisDateOf(instanceOf(), toIsoDate(new Date()));
    if (today) scrollDateToCenter(instanceOf(), today, viewportWidth());
  }, [instanceOf, viewportWidth]);

  // Jump to today: scroll the view to it. When today is outside the days the timeline covers, the
  // range is made longer first and the view goes to today once the chart has it.
  const jumpAfterRange = useRef(false);
  const jumpToToday = () => {
    const today = toIsoDate(new Date());
    if (today < range.startTime || today > range.endTime) {
      jumpAfterRange.current = true;
      useAppStore.getState().setVisibleRange(rangeIncluding(range, today));
      return;
    }
    centerOnToday();
  };

  // A new range chosen by the user (or fitted, or lengthened for today): show its beginning, or
  // today when that is why it changed. Only a range this has not handled yet: the one the chart
  // opens with has its own jump, and StrictMode's second run in development changes nothing.
  const handledRange = useRef(visibleRange);
  useEffect(() => {
    if (handledRange.current === visibleRange) return;
    handledRange.current = visibleRange;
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

  return { jumpToToday };
}
