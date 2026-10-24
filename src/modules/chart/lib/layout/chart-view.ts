import { DAY_MS } from '../../../../shared/utils/date';
import type { IOptions } from '@xpyjs/gantt-react';
import type { ProjectEvent, Task } from '../../../../shared/api/types';
import { toIsoDate } from '../../../../shared/utils/date';
import { DEFAULT_ZOOM, type DateSpan } from '../../chart-view-slice';
import { chartRange } from './chart-data';

// The timeline's zoom. The toolbar slider is 0 to 100; here it becomes the width of a day in
// pixels (on a log scale, so every step feels the same), and the width decides whether the chart
// counts in days, weeks or months. Only the horizontal scale changes: rows keep their height.

type ScaleUnits = NonNullable<IOptions['scaleUnit']>;
export type Granularity = 'day' | 'week' | 'month';

const MAX_PIXELS_PER_DAY = 64;
/** What the default zoom (the one the chart opens with) draws: a day is this many pixels. */
const DEFAULT_PIXELS_PER_DAY = 30;
/** The most zoomed-out view shows this many days across the chart: a year. */
const DAYS_ON_SCREEN_AT_MIN = 365;
/** Only for a chart too narrow to measure (or not measured yet). */
const FALLBACK_VIEWPORT = 1100;
/** From this many pixels per day the chart draws a cell per day; from the next, one per week. */
const DAY_FROM = 14;
const WEEK_FROM = 5;
const DAYS_PER_MONTH = 30.4;

export const GRANULARITY_LABEL: Record<Granularity, string> = {
  day: 'Days',
  week: 'Weeks',
  month: 'Months',
};

/**
 * The width of a day for a zoom of 0 to 100, on a log scale so every step feels the same. Zoom 0
 * shows a whole year across the chart's visible width (`viewportWidth`): zooming out further would
 * make a task too small to see. The default zoom is always the same size; the minimum is what moves
 * with the screen (a wider screen draws a year with wider days).
 */
export function pixelsPerDay(zoom: number, viewportWidth: number): number {
  const z = Math.min(100, Math.max(0, zoom));
  const width = viewportWidth > 0 ? viewportWidth : FALLBACK_VIEWPORT;
  const min = Math.min(DEFAULT_PIXELS_PER_DAY, Math.max(0.5, width / DAYS_ON_SCREEN_AT_MIN));
  return z <= DEFAULT_ZOOM
    ? min * (DEFAULT_PIXELS_PER_DAY / min) ** (z / DEFAULT_ZOOM)
    : DEFAULT_PIXELS_PER_DAY *
        (MAX_PIXELS_PER_DAY / DEFAULT_PIXELS_PER_DAY) **
          ((z - DEFAULT_ZOOM) / (100 - DEFAULT_ZOOM));
}

/**
 * The width of a day the chart is drawn with: `pixelsPerDay` to 2 significant digits (#65). Zoomed
 * out it follows the window's width; rounded, resizing changes it only every few per cent of width
 * (and at the default zoom or closer, never), so the chart is drawn anew only then: the chart fits
 * its canvas to a new size by itself, while a new scale is a whole new set of options.
 */
export function dayWidth(zoom: number, viewportWidth: number): number {
  return Number(pixelsPerDay(zoom, viewportWidth).toPrecision(2));
}

export interface ChartScale {
  granularity: Granularity;
  pixelsPerDay: number;
  /** The header rows and the width of a cell, in the chart's own format. */
  scaleUnit: ScaleUnits;
}

/** How the timeline counts (days, weeks, months) for a day `perDay` pixels wide (see dayWidth). */
export function scaleFor(perDay: number): ChartScale {
  if (perDay >= DAY_FROM) {
    return {
      granularity: 'day',
      pixelsPerDay: perDay,
      scaleUnit: [
        { unit: 'month', step: 1, format: 'MMM YYYY' },
        { unit: 'day', step: 1, format: perDay >= 26 ? 'Do' : 'D', cellWidth: perDay },
      ],
    };
  }
  if (perDay >= WEEK_FROM) {
    return {
      granularity: 'week',
      pixelsPerDay: perDay,
      scaleUnit: [
        { unit: 'month', step: 1, format: 'MMM YYYY' },
        { unit: 'week', step: 1, format: 'D', cellWidth: perDay * 7 },
      ],
    };
  }
  return {
    granularity: 'month',
    pixelsPerDay: perDay,
    scaleUnit: [
      { unit: 'year', step: 1, format: 'YYYY' },
      { unit: 'month', step: 1, format: 'MMM', cellWidth: perDay * DAYS_PER_MONTH },
    ],
  };
}

/**
 * The days the chart covers: the range the user chose, or one that fits the tasks, the events and
 * today.
 */
export function effectiveRange(
  tasks: readonly Task[],
  visibleRange: DateSpan | null,
  events: readonly ProjectEvent[] = [],
): DateSpan {
  return visibleRange ?? chartRange([...tasks, ...events]);
}

const parseIso = (iso: string) => {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function addDaysIso(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseIso(to).getTime() - parseIso(from).getTime()) / DAY_MS);
}

/** `range`, made longer if needed so that `day` is in it (with room around it). */
export function rangeIncluding(range: DateSpan, day: string): DateSpan {
  if (day >= range.startTime && day <= range.endTime) return range;
  return day < range.startTime
    ? { startTime: addDaysIso(day, -14), endTime: range.endTime }
    : { startTime: range.startTime, endTime: addDaysIso(day, 60) };
}
