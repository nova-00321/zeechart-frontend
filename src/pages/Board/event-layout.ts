import { useEffect, useState, type RefObject } from 'react';
import type { ProjectEvent } from '../../api/types';
import { addDaysIso, leftOfDay, scrollOf } from './chart-axis';
import { onChartDraw } from './chart-konva';

interface Box {
  left: number;
  width: number;
}

export interface EventLayout {
  /** The chart's own area (the canvas), relative to the frame it sits in. */
  chart: { left: number; top: number; width: number; height: number };
  scrollX: number;
  scrollY: number;
  /** Where each event is, in pixels from the left edge of the chart area. */
  boxes: Record<string, Box>;
}

const key = (layout: EventLayout) => JSON.stringify(layout);

/**
 * Works out where the events are, and keeps that up to date. The chart reports no scrolling, so
 * this reads the chart again after every time it draws (scrolling, zooming, resizing, dragging).
 */
export function useEventLayout(
  frameRef: RefObject<HTMLElement | null>,
  instanceOf: () => unknown,
  events: readonly ProjectEvent[],
): EventLayout | null {
  const [layout, setLayout] = useState<EventLayout | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let last = '';
    const update = () => {
      const instance = instanceOf();
      const chartEl = frame.querySelector<HTMLElement>('.x-gantt-chart');
      if (!instance || !chartEl) return;
      const frameBox = frame.getBoundingClientRect();
      const chartBox = chartEl.getBoundingClientRect();
      const { x, y } = scrollOf(instance);
      const boxes: Record<string, Box> = {};
      for (const event of events) {
        const from = leftOfDay(instance, event.startDate.slice(0, 10));
        const to = leftOfDay(instance, addDaysIso(event.endDate.slice(0, 10), 1));
        if (from === undefined || to === undefined) continue;
        boxes[event.id] = { left: Math.round(from - x), width: Math.max(Math.round(to - from), 4) };
      }
      const next: EventLayout = {
        chart: {
          left: Math.round(chartBox.left - frameBox.left),
          top: Math.round(chartBox.top - frameBox.top),
          width: Math.round(chartBox.width),
          height: Math.round(chartBox.height),
        },
        scrollX: Math.round(x),
        scrollY: Math.round(y),
        boxes,
      };
      // Only a real change is a new state, so drawing without one costs nothing.
      const signature = key(next);
      if (signature === last) return;
      last = signature;
      setLayout(next);
    };
    update();
    const stopListening = onChartDraw(update);
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    return () => {
      stopListening();
      observer.disconnect();
    };
  }, [frameRef, instanceOf, events]);

  return layout;
}
