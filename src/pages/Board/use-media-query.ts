import { useSyncExternalStore } from 'react';

/** Whether a CSS media query matches now, and re-renders when that changes (a window resize, a rotation). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** A phone: narrower than Tailwind's `md` breakpoint (768px), where the page changes its layout too. */
export const PHONE_QUERY = '(max-width: 767.98px)';
