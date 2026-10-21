import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { useAppStore } from '../../../shared/store/app-store';
import { chartHover } from '../lib/interactions/chart-hover';
import { watchBarReorder } from '../lib/interactions/chart-bar-reorder';
import { isFiller, type ChartItem } from '../lib/layout/chart-data';
import { currentRowHeight, HEADER_HEIGHT } from '../lib/layout/chart-dimensions';
import { placeAfterRowDrag, reloadRows } from '../lib/layout/chart-rows';

interface RowOrder {
  /** The tasks as the chart's tree (see buildChartData). */
  taskRows: ChartItem[];
  /** Everything the chart is given (the tasks, the Events row, empty rows, the end marker). */
  data: unknown[];
  instanceOf: () => unknown;
  frameRef: RefObject<HTMLDivElement | null>;
}

/**
 * The order of the rows. The chart's in-place update keeps a row where it was among its old
 * siblings, and loses a row that changed group (its index of tasks goes stale: a bar dragged
 * afterwards is no longer found). So whenever the order or the groups change (a row dragged, a
 * duplicate put after its original, a task grouped, an order saved elsewhere), its row tree is
 * built again from the stored order, in the same chart (see reloadRows). Building a new chart
 * instead blanks it for a frame. Rows and bars dragged to another place are saved through the store.
 */
export function useRowOrder({ taskRows, data, instanceOf, frameRef }: RowOrder) {
  const treeShape = useMemo(() => {
    const parts: string[] = [];
    const walk = (items: ChartItem[], parentId: string) =>
      items.forEach((item) => {
        parts.push(`${item.id}<${parentId}`);
        walk(item.children, item.id);
      });
    walk(taskRows, '');
    return parts.join('|');
  }, [taskRows]);
  // `reloadTick` asks for the same when the store did not change but the chart did: a row dragged
  // where it was, or refused (the chart has already moved the row in its own tree, so it is put
  // back), or a bar drag that is not saved (it shows its stored dates again).
  const [reloadTick, setReloadTick] = useState(0);
  const reloadFromStore = useCallback(() => setReloadTick((tick) => tick + 1), []);
  // A new chart is the fallback when the internals are missing (a library update).
  const [chartEpoch, setChartEpoch] = useState(0);
  // `data` is read when the rows are reloaded, not watched: it changes with every edit, the shape
  // only with the order.
  const reloadInChart = useEffectEvent(() => {
    const instance = instanceOf();
    // Only when the library has changed and its tree can't be reached: a new chart, once per change.
    if (instance && !reloadRows(instance, data)) setChartEpoch((epoch) => epoch + 1);
  });
  const shownShape = useRef<{ shape: string; tick: number } | null>(null);
  // A layout effect: it runs before the chart's own update with these options, which then draws
  // the new tree once.
  useLayoutEffect(() => {
    const shown = shownShape.current;
    shownShape.current = { shape: treeShape, tick: reloadTick };
    if (!shown || (shown.shape === treeShape && shown.tick === reloadTick)) return;
    reloadInChart();
  }, [treeShape, reloadTick]);

  const onDragRow = (_target: unknown, source: unknown) => {
    if (isFiller(source)) return;
    const id = (source as ChartItem).id;
    const place = placeAfterRowDrag(instanceOf(), id);
    if (!place) {
      reloadFromStore();
      return;
    }
    void useAppStore.getState().moveTaskTo(id, place.parentId, place.index).then(reloadFromStore);
  };
  // A bar dragged up or down goes to another place the same way (see chart-bar-reorder). While it
  // does, the dates its date drag reports are not saved (see useBarDrag).
  const reordering = useRef(false);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    return watchBarReorder({
      frame,
      instanceOf,
      rowHeight: currentRowHeight,
      headerHeight: HEADER_HEIGHT,
      onStart: () => {
        reordering.current = true;
        chartHover.set(null);
      },
      onDrop: (id, place) =>
        void useAppStore
          .getState()
          .moveTaskTo(id, place.parentId, place.index)
          .then(reloadFromStore),
      onEnd: () => {
        reordering.current = false;
      },
    });
  }, [instanceOf, frameRef, reloadFromStore]);

  return { chartEpoch, onDragRow, reordering, reloadFromStore };
}
