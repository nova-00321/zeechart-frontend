import { useEffect, useState } from 'react';
import { createCellHost } from '../lib/konva-patches/chart-cell-host';
import { EVENTS_LANE_ID, type ChartItem } from '../lib/layout/chart-data';

/**
 * Lets table cells hold React components. A task keeps the same cell element for as long as it
 * exists, so the chart re-creating its cells (scrolling, folding, an edit) never shows an empty one.
 */
export function useCellHost(taskRows: ChartItem[], showEvents: boolean) {
  const [cells] = useState(createCellHost);
  useEffect(() => {
    // Runs after the chart has been given the new rows: forget the cells of removed tasks.
    const ids = new Set<string>();
    const collect = (items: ChartItem[]) =>
      items.forEach((item) => {
        ids.add(item.id);
        collect(item.children);
      });
    collect(taskRows);
    if (showEvents) ids.add(EVENTS_LANE_ID);
    cells.retain(ids);
  }, [cells, taskRows, showEvents]);
  useEffect(() => () => cells.destroy(), [cells]);
  return cells;
}
