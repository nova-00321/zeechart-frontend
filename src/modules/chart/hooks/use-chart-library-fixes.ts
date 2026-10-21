import type { IOptions } from '@xpyjs/gantt-react';
import { useEffect } from 'react';
import { stopTodayBounce } from '../lib/interactions/chart-scroll';
import { stopDragEndAxisWidening } from '../lib/konva-patches/chart-dragend';
import { guardScrollbarAfterDestroy } from '../lib/konva-patches/chart-scrollbar-guard';
import { setTableCollapsed } from '../lib/layout/chart-axis';
import { PHONE_QUERY, useMediaQuery } from './use-media-query';

/**
 * What the chart library needs put right after every new set of options (it may have rebuilt the
 * chart): see each file in konva-patches/.
 */
export function useChartLibraryFixes(options: IOptions, instanceOf: () => unknown) {
  // The chart's drag-end handler widens its time axis for no reason, and a dropped bar jumps for a
  // moment (see chart-dragend). Wrap it once the chart has its rows; again after each new set of
  // options, in case the chart was rebuilt.
  useEffect(() => {
    stopDragEndAxisWidening(instanceOf());
    // And its scrollbar throws after a rebuild (see chart-scrollbar-guard).
    guardScrollbarAfterDestroy(instanceOf());
  }, [options, instanceOf]);

  // The chart creates the "today" marker (and its endless bobbing) when it first draws, and again
  // if it is rebuilt: look for it for a moment after every change of options and stop it.
  useEffect(() => {
    let tries = 0;
    const timer = setInterval(() => {
      if (stopTodayBounce(instanceOf()) || ++tries > 25) clearInterval(timer);
    }, 200);
    return () => clearInterval(timer);
  }, [options, instanceOf]);

  // On a phone the chart's task list is hidden, so the timeline has the whole width. The chart has
  // its own collapsed state for the list (what its arrow button toggles): set it to match the
  // screen after every change of options too, in case the chart starts afresh with the list open.
  const isPhone = useMediaQuery(PHONE_QUERY);
  useEffect(() => {
    setTableCollapsed(instanceOf(), isPhone);
  }, [isPhone, options, instanceOf]);
}
