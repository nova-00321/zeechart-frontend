import { useEffect, type RefObject } from 'react';
import { registerChartAnchors } from '../../live-sync';
import { chartAnchors } from '../lib/interactions/chart-cursor-anchors';
import { currentRowHeight, HEADER_HEIGHT } from '../lib/layout/chart-dimensions';

/**
 * Others' pointers over the chart are sent as a day and a row, and shown at that day and row here
 * (live cursors: screens differ in size, zoom, scroll and folded groups).
 */
export function useLiveCursorAnchors(
  frameRef: RefObject<HTMLDivElement | null>,
  instanceOf: () => unknown,
) {
  useEffect(
    () =>
      registerChartAnchors(
        chartAnchors({
          frame: () => frameRef.current,
          instance: instanceOf,
          headerHeight: HEADER_HEIGHT,
          rowHeight: currentRowHeight,
        }),
      ),
    [frameRef, instanceOf],
  );
}
