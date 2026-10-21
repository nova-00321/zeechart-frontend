import { useEffect } from 'react';
import { editLocked, useAppStore } from '../../../shared/store/app-store';
import { useStableHandler } from './use-stable-handler';

/**
 * Runs `close` when the chart becomes locked: the Lock switch, or being made a viewer by an owner
 * while something that edits is open (its Save would only be refused). Each part of the chart
 * closes its own (a link's control, a menu, a dialog).
 */
export function useOnLock(close: () => void) {
  const onLock = useStableHandler(close);
  useEffect(
    () =>
      useAppStore.subscribe((state, previous) => {
        if (editLocked(state) && !editLocked(previous)) onLock();
      }),
    [onLock],
  );
}
