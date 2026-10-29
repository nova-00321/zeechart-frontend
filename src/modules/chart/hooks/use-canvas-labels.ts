import { useLayoutEffect } from 'react';
import type { Dependency, Task } from '../../../shared/api/types';
import { barLabels, linkLags } from '../lib/konva-patches/chart-konva';
import type { ChartColors } from '../lib/layout/chart-colors';
import { BAR_HEIGHT, HALF_BAR_HEIGHT } from '../lib/layout/chart-dimensions';

/**
 * What the canvas hooks draw (see chart-konva): the lag badges and the names on the bars. Set before
 * the chart is given the same change (a layout effect runs before the chart's own update), so what
 * it draws is right the first time and no extra redraw is needed: every change here is also a
 * change of the chart's options, which makes it draw.
 */
export function useCanvasLabels(
  tasks: readonly Task[],
  dependencies: readonly Dependency[],
  colors: ChartColors,
  half: boolean,
  rowHeight: number,
) {
  useLayoutEffect(() => {
    linkLags.clear();
    for (const link of dependencies) if (link.lagDays) linkLags.set(link.id, link.lagDays);
    barLabels.names.clear();
    barLabels.colors.clear();
    barLabels.groupProgress.clear();
    for (const task of tasks) {
      barLabels.names.set(task.id, task.name);
      barLabels.colors.set(task.id, task.color);
      if (task.type === 'group') barLabels.groupProgress.set(task.id, task.progress);
    }
    barLabels.ink = colors.ink;
    barLabels.halo = colors.card;
    barLabels.size = half ? 10 : 12;
    barLabels.barHeight = half ? HALF_BAR_HEIGHT : BAR_HEIGHT;
    barLabels.rowHeight = rowHeight;
  }, [dependencies, tasks, colors, half, rowHeight]);
}
