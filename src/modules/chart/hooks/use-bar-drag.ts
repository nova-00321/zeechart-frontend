import { useEffect, useRef, type RefObject } from 'react';
import { useAppStore } from '../../../shared/store/app-store';
import { toast } from '../../../shared/store/toast-store';
import { chartHover } from '../lib/interactions/chart-hover';
import { scrollLeftOf } from '../lib/interactions/chart-scroll';
import { findSnap, snapDates, type SnapTarget } from '../lib/interactions/chart-snap';
import { onChartDraw } from '../lib/konva-patches/chart-konva';
import { isFiller, type ChartItem } from '../lib/layout/chart-data';
import { HEADER_HEIGHT } from '../lib/layout/chart-dimensions';

/** "YYYY-MM-DD" from a date the chart hands back (a string, or a dayjs object). */
const toDay = (value: unknown): string =>
  typeof value === 'string'
    ? value.slice(0, 10)
    : ((value as { format?: (pattern: string) => string } | null)?.format?.('YYYY-MM-DD') ?? '');

interface BarDrag {
  instanceOf: () => { getDataById?: (id: string) => unknown } | undefined;
  frameRef: RefObject<HTMLDivElement | null>;
  /** A bar is being dragged to another row (see useRowOrder): its dates are not saved. */
  reordering: RefObject<boolean>;
  /** Shows the stored rows again (see useRowOrder). */
  reloadFromStore: () => void;
}

/**
 * Bars dragged to new dates. While a bar is dragged, its moving edge snaps to the other tasks'
 * edges (the toolbar's Snap switch): a guide line shows where, and the drop takes that day. Read on
 * every draw (see chart-snap); the last snap of the drag is what onMove applies.
 */
export function useBarDrag({ instanceOf, frameRef, reordering, reloadFromStore }: BarDrag) {
  const snapRef = useRef<SnapTarget | null>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      onChartDraw(() => {
        const instance = instanceOf();
        const { snapEnabled, tasks: current } = useAppStore.getState();
        const snap = snapEnabled && instance ? findSnap(instance, current) : null;
        snapRef.current = snap;
        const guide = guideRef.current;
        const frame = frameRef.current;
        const chart = frame?.querySelector<HTMLElement>('.x-gantt-chart');
        if (!guide) return;
        if (!snap || !frame || !chart || !instance) {
          guide.style.display = 'none';
          return;
        }
        const frameBox = frame.getBoundingClientRect();
        const chartBox = chart.getBoundingClientRect();
        guide.style.display = 'block';
        guide.style.left = `${chartBox.left - frameBox.left + snap.left - scrollLeftOf(instance)}px`;
        guide.style.top = `${chartBox.top - frameBox.top + HEADER_HEIGHT}px`;
        guide.style.height = `${Math.max(0, chartBox.height - HEADER_HEIGHT)}px`;
      }),
    [instanceOf, frameRef],
  );

  // Drag ended: the store takes the new dates now and the API is called behind the scenes. The
  // chart reports every task the drag touched (the bar, and its groups when they stretched), each
  // with its new dates in "row". If any of them can't be read the whole drag is dropped and the
  // chart goes back to the saved dates: saving the rest would store a group's new range while the
  // task that caused it keeps its old dates.
  const onMove = (changes: { row?: ChartItem; old?: { id?: string } }[]) => {
    chartHover.set(null);
    // The drag is over: the guide goes, and its snap (if any) is used below.
    const snap = snapRef.current;
    snapRef.current = null;
    if (guideRef.current) guideRef.current.style.display = 'none';
    // The bar went up or down to another place: its dates stay as stored.
    if (reordering.current) {
      reloadFromStore();
      return;
    }
    const instance = instanceOf();
    const moves = changes.map(({ row, old }) => {
      const source = (row ?? (old?.id ? instance?.getDataById?.(old.id) : undefined)) as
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
      // Back to the stored dates.
      reloadFromStore();
      return;
    }
    const dropped = moves.filter((move) => move !== null);
    // The dragged edge takes the day of the edge it snapped to.
    if (snap) {
      const at = dropped.findIndex((move) => move.id === snap.taskId);
      const stored = useAppStore.getState().tasks.find((task) => task.id === snap.taskId);
      if (at >= 0 && stored) {
        const snapped = snapDates(
          snap,
          { startDate: stored.startDate.slice(0, 10), endDate: stored.endDate.slice(0, 10) },
          dropped[at]!,
        );
        if (snapped) dropped[at] = { ...dropped[at]!, ...snapped };
      }
    }
    useAppStore.getState().moveTasks(dropped);
  };

  return { guideRef, onMove };
}
