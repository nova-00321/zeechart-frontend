// What a pointer is over, so another screen shows it over the same thing: the same day and task of
// the chart, the same task in the task board, the same card. Screens differ in size, zoom, scroll
// and folded groups, so a place on the layout (the fallback: fractions of the board area) can be
// over something else there. Mirrors CursorAnchor in the backend's realtime.types.ts.

export type CursorAnchor =
  /** The chart's timeline: a day and how far into it; a row (a task id or a chart row id; null: the
   * dates header, then `ry` is how far down it) and how far down the row. */
  | { k: 't'; day: string; dx: number; row: string | null; ry: number }
  /** The chart's task list: a row, how far across the list and down the row. */
  | { k: 'l'; fx: number; row: string; ry: number }
  /** An element marked `data-cursor-anchor="<key>"`, and where in it. */
  | { k: 'e'; key: string; fx: number; fy: number };

/** Where an anchor is on this screen (client pixels); 'away': scrolled out of view; null: unknown. */
export type Placed = { x: number; y: number } | 'away' | null;

/** The chart answers for its own area (ChartBoard registers it: only it knows its axis and rows). */
export interface ChartAnchors {
  /** What is under the point, if it is over the chart (undefined: not over the chart). */
  anchorAt(clientX: number, clientY: number): CursorAnchor | undefined;
  place(at: Extract<CursorAnchor, { k: 't' | 'l' }>): Placed;
}

let chart: ChartAnchors | null = null;

/** Called by the chart when it is on screen; the returned function unregisters it. */
export function registerChartAnchors(anchors: ChartAnchors): () => void {
  chart = anchors;
  return () => {
    if (chart === anchors) chart = null;
  };
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** What the pointer at (clientX, clientY), over `target`, is over; undefined: nothing known. */
export function anchorAt(
  clientX: number,
  clientY: number,
  target: Element | null,
): CursorAnchor | undefined {
  const inChart = chart?.anchorAt(clientX, clientY);
  if (inChart) return inChart;
  const element = target?.closest<HTMLElement>('[data-cursor-anchor]');
  const key = element?.dataset.cursorAnchor;
  if (!element || !key) return undefined;
  const box = element.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return undefined;
  return {
    k: 'e',
    key,
    fx: clamp01((clientX - box.left) / box.width),
    fy: clamp01((clientY - box.top) / box.height),
  };
}

/** Where an anchor is on this screen. */
export function placeOf(at: CursorAnchor): Placed {
  if (at.k !== 'e') return chart ? chart.place(at) : null;
  const element = document.querySelector<HTMLElement>(
    `[data-cursor-anchor="${CSS.escape(at.key)}"]`,
  );
  if (!element) return null;
  const box = element.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return 'away';
  return { x: box.left + at.fx * box.width, y: box.top + at.fy * box.height };
}
