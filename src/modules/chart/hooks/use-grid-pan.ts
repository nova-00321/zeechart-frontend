import { useEffect, useRef } from 'react';
import {
  isEmptyGrid,
  scrollLeftOf,
  scrollToPosition,
  scrollTopOf,
} from '../lib/interactions/chart-scroll';

/**
 * Panning: pressing on the empty grid and dragging scrolls the timeline, sideways and up or down.
 * A press on a bar, a link or a link dot is theirs, not a pan. One finger does the same.
 */
export function useGridPan(instanceOf: () => unknown) {
  const panFrom = useRef<{ x: number; y: number; scrollX: number; scrollY: number } | null>(null);
  useEffect(() => {
    const move = (event: MouseEvent) => {
      const from = panFrom.current;
      if (!from) return;
      // The timeline follows the pointer: dragging left or up shows what is to the right or below.
      scrollToPosition(instanceOf(), {
        x: from.scrollX - (event.clientX - from.x),
        y: from.scrollY - (event.clientY - from.y),
      });
    };
    const stop = () => {
      if (!panFrom.current) return;
      panFrom.current = null;
      document.body.style.cursor = '';
    };
    // A finger does the same. The library has no touch handling, and a touch drag sends no mouse
    // events, so without this a phone could not move the timeline (the scrollbars are hidden).
    const touchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!panFrom.current || !touch) return;
      event.preventDefault();
      move(touch as unknown as MouseEvent);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
    window.addEventListener('touchmove', touchMove, { passive: false });
    window.addEventListener('touchend', stop);
    window.addEventListener('touchcancel', stop);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
      window.removeEventListener('touchmove', touchMove);
      window.removeEventListener('touchend', stop);
      window.removeEventListener('touchcancel', stop);
      stop();
    };
  }, [instanceOf]);
  const startPan = (event: React.MouseEvent) => {
    if (event.button !== 0 || (event.target as HTMLElement).tagName !== 'CANVAS') return;
    const instance = instanceOf();
    if (!instance || !isEmptyGrid(instance, event)) return;
    panFrom.current = {
      x: event.clientX,
      y: event.clientY,
      scrollX: scrollLeftOf(instance),
      scrollY: scrollTopOf(instance),
    };
    document.body.style.cursor = 'grabbing';
  };
  // One finger on the empty grid pans, as a press with the mouse does. A second finger cancels it.
  const startTouchPan = (event: React.TouchEvent) => {
    const touch = event.touches[0];
    if (
      event.touches.length !== 1 ||
      !touch ||
      (event.target as HTMLElement).tagName !== 'CANVAS'
    ) {
      panFrom.current = null;
      return;
    }
    const instance = instanceOf();
    if (!instance || !isEmptyGrid(instance, touch)) return;
    panFrom.current = {
      x: touch.clientX,
      y: touch.clientY,
      scrollX: scrollLeftOf(instance),
      scrollY: scrollTopOf(instance),
    };
  };
  return { startPan, startTouchPan };
}
