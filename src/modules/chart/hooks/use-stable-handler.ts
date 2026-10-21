import { useCallback, useLayoutEffect, useRef } from 'react';

/**
 * A function that never changes but always runs the latest `handler`. For the chart library's
 * handlers: it binds them once, when it mounts, so a handler that changed afterwards would never
 * be called and the chart would go on with the old one (#64). The latest is put in place before
 * the browser paints, so no event can reach the old one.
 */
export function useStableHandler<Args extends unknown[], Result>(
  handler: (...args: Args) => Result,
): (...args: Args) => Result {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  return useCallback((...args: Args) => latest.current(...args), []);
}
