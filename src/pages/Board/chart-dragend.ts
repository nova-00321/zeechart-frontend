// A bug in the chart (0.1.3) that made a dropped bar jump for a moment.
//
// When a drag ends, the chart's handler (Slider.handleDragEnd) compares the dragged shape's x
// *inside its group* with the scroll position. Whenever the chart is scrolled further than that
// small x, it decides the bar has been dragged off the left side and widens the time axis to the
// left (`expand("left", n)`), n being as many days as the scroll is long. That happens even when
// only the right end of a bar was resized. The page then gives the chart the saved dates, and the
// chart builds all its bars against the widened axis (every bar 19 days too far right in one case),
// and only then puts the axis start back (the `chart.startTime` option) and lays the bars out again.
// For two or three frames the bar that was just dropped is drawn far from where it belongs: it
// "disappears" and comes back. The same widening was behind the timeline shaking to the right.
//
// The page controls the days shown itself (the zoom, the range picker, the invisible end row) and
// the chart extends its end by itself for a task that goes past it, so the widening is never wanted.
// This turns `expand` into a no-op while `handleDragEnd` runs. The chart's auto-expand while a drag
// is held near an edge is a different code path (and is off, see `bar.move.lock`).

interface TimeAxisLike {
  expand?: (...args: unknown[]) => unknown;
}
interface SliderLike {
  handleDragEnd?: (...args: unknown[]) => unknown;
  context?: { store?: { getTimeAxis?: () => TimeAxisLike } };
}
interface ChartInternals {
  context?: {
    renderer?: {
      chart?: { bodyGroup?: { rowsCache?: Map<string, { slider?: SliderLike }> } };
    };
  };
}

// The original is kept on the prototype itself, so a code reload while developing wraps the
// original again and does not stack wrappers.
const ORIGINAL = '__zeeChartHandleDragEnd';

/**
 * Stop the chart's drag-end handler from widening the time axis. Safe to call again and again.
 * Returns true once the handler is wrapped (false when the chart has no row yet, or has changed).
 */
export function stopDragEndAxisWidening(instance: unknown): boolean {
  const rows = (instance as ChartInternals | null | undefined)?.context?.renderer?.chart?.bodyGroup
    ?.rowsCache;
  if (!rows) return false;
  let slider: SliderLike | undefined;
  for (const row of rows.values()) {
    if (row.slider) {
      slider = row.slider;
      break;
    }
  }
  if (!slider) return false;
  const proto = Object.getPrototypeOf(slider) as Record<string, unknown> | null;
  if (!proto || typeof proto.handleDragEnd !== 'function') return false;

  const original = (proto[ORIGINAL] ?? proto.handleDragEnd) as NonNullable<
    SliderLike['handleDragEnd']
  >;
  proto[ORIGINAL] = original;
  proto.handleDragEnd = function (this: SliderLike, ...args: unknown[]) {
    const axis = this.context?.store?.getTimeAxis?.();
    if (!axis) return original.apply(this, args);
    const own = Object.prototype.hasOwnProperty.call(axis, 'expand');
    const kept = axis.expand;
    axis.expand = () => undefined;
    try {
      return original.apply(this, args);
    } finally {
      if (own) axis.expand = kept;
      else delete axis.expand;
    }
  };
  return true;
}
