import type { StateCreator } from 'zustand';

/** The zoom the chart opens with: about 30 pixels for a day. The slider runs from 0 to 100. */
export const DEFAULT_ZOOM = 80;

/** A span of days, "YYYY-MM-DD" at both ends (the end day is included). */
export interface DateSpan {
  startTime: string;
  endTime: string;
}

export interface ChartViewSlice {
  /** How far the timeline is zoomed in, 0 to 100 (the toolbar slider's value). */
  zoom: number;
  /**
   * The days the timeline covers when the user has chosen them (date range picker, or "jump to
   * today" reaching outside the range). Null: the range is worked out from the tasks.
   */
  visibleRange: DateSpan | null;
  /** Whether the Events row (and the events drawn on the chart) is shown: the toolbar's switch. */
  showEvents: boolean;
  /** Whether a dragged bar snaps to the other tasks' edges: the toolbar's Snap switch. */
  snapEnabled: boolean;
  /** The toolbar's Lock switch: on, the chart only shows the plan (nothing in it can be changed). */
  chartLocked: boolean;
  /** The toolbar's Half switch: rows half as tall, so twice as many tasks fit. */
  halfRows: boolean;
  setZoom: (zoom: number) => void;
  setVisibleRange: (range: DateSpan | null) => void;
  setShowEvents: (show: boolean) => void;
  setSnapEnabled: (snap: boolean) => void;
  setChartLocked: (locked: boolean) => void;
  setHalfRows: (half: boolean) => void;
}

// The view lives in the store, not in the chart's own state, so the toolbar and the chart share it
// and it stays the same across re-renders and remounts of either.
export const createChartViewSlice: StateCreator<ChartViewSlice> = (set) => ({
  zoom: DEFAULT_ZOOM,
  visibleRange: null,
  showEvents: true,
  snapEnabled: true,
  chartLocked: false,
  halfRows: false,
  setZoom: (zoom) => set({ zoom: Math.min(100, Math.max(0, zoom)) }),
  setVisibleRange: (visibleRange) => set({ visibleRange }),
  setShowEvents: (showEvents) => set({ showEvents }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  setChartLocked: (chartLocked) => set({ chartLocked }),
  setHalfRows: (halfRows) => set({ halfRows }),
});
