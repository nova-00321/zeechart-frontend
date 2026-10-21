import { useRef } from 'react';
import { useAppStore } from '../../../shared/store/app-store';
import { taskAtPoint } from '../lib/konva-patches/chart-konva';
import { isLocked } from '../lib/layout/chart-dimensions';

/**
 * A double tap on a bar opens the editor (on a phone the chart answers no taps, and the task lists
 * are hidden: this is the way to edit, rename or delete a task there). Only a short touch that
 * stayed put is a tap (not the end of a drag of a bar, or of a pan).
 */
export function useDoubleTap(setEditingId: (id: string | null) => void) {
  const lastTap = useRef({ at: 0, x: 0, y: 0 });
  // Where and when the finger went down.
  const touchStart = useRef({ at: 0, x: 0, y: 0, fingers: 0 });
  const noteTouch = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (touch) {
      touchStart.current = {
        at: event.timeStamp,
        x: touch.clientX,
        y: touch.clientY,
        fingers: event.touches.length,
      };
    }
  };
  const doubleTap = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.changedTouches[0];
    if (!touch || event.touches.length > 0) return;
    const start = touchStart.current;
    const tapped =
      start.fingers === 1 &&
      event.timeStamp - start.at < 300 &&
      Math.hypot(touch.clientX - start.x, touch.clientY - start.y) < 10;
    if (!tapped) {
      lastTap.current.at = 0;
      return;
    }
    const before = lastTap.current;
    lastTap.current = { at: event.timeStamp, x: touch.clientX, y: touch.clientY };
    const twice =
      event.timeStamp - before.at < 350 &&
      Math.hypot(touch.clientX - before.x, touch.clientY - before.y) < 24;
    if (!twice || isLocked()) return;
    const id = taskAtPoint(event.currentTarget, touch.clientX, touch.clientY);
    if (!id || !useAppStore.getState().tasks.some((task) => task.id === id)) return;
    lastTap.current.at = 0;
    event.preventDefault();
    setEditingId(id);
  };
  return { noteTouch, doubleTap };
}
