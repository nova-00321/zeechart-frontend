import type { Socket } from 'socket.io-client';
import { anchorAt } from './cursor-anchors';
import { CURSOR_AREA, liveCursors } from './live-cursors';
import type { CursorMessage } from './live-sync-messages';

/** This tab's pointer is sent at most this often (the server takes one every 30 ms at most). */
const CURSOR_MS = 50;

/**
 * Cursors: shows where the others point, and sends where this tab does. `selected` is the project
 * on screen. Returns the function that stops sending.
 */
export function startCursors(socket: Socket, selected: () => string | null): () => void {
  socket.on('cursor', (message: CursorMessage) => {
    if (message.projectId !== selected()) return;
    if (message.x === null || message.y === null) liveCursors.hide(message.id);
    else
      liveCursors.move({
        id: message.id,
        userId: message.userId,
        name: message.name,
        x: message.x,
        y: message.y,
        at: message.at,
      });
  });
  // This tab's pointer, at most every CURSOR_MS (the last position is always sent): what it is over
  // (cursor-anchors.ts: a day and row of the chart, a task, a card), and as a fallback fractions of
  // the board area. Worked out when it is sent, so a scroll of the chart under a still pointer is
  // sent too. Hidden when it leaves the board or the window.
  let sentAt = 0;
  let shown = false;
  let pointer: { clientX: number; clientY: number; target: Element | null } | null = null;
  let cursorTimer: ReturnType<typeof setTimeout> | undefined;
  const cursorNow = () => {
    if (!pointer) return null;
    const box = document.querySelector(CURSOR_AREA)?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return null;
    const x = (pointer.clientX - box.left) / box.width;
    const y = (pointer.clientY - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    const at = anchorAt(pointer.clientX, pointer.clientY, pointer.target);
    return at ? { x, y, at } : { x, y };
  };
  const sendCursor = () => {
    cursorTimer = undefined;
    if (!socket.connected || !selected()) return;
    sentAt = Date.now();
    const cursor = cursorNow();
    if (cursor) {
      socket.volatile.emit('cursor', cursor);
      shown = true;
    } else if (shown) {
      // A hide must arrive: not volatile.
      socket.emit('cursor', { x: null, y: null });
      shown = false;
    }
  };
  const pointAt = (place: typeof pointer) => {
    pointer = place;
    if (!place && !shown) return;
    if (cursorTimer) return;
    const wait = Math.max(0, CURSOR_MS - (Date.now() - sentAt));
    cursorTimer = setTimeout(sendCursor, wait);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    pointAt({
      clientX: event.clientX,
      clientY: event.clientY,
      target: event.target instanceof Element ? event.target : null,
    });
  };
  const onPointerOut = (event: PointerEvent) => {
    // Out of the window (no element under it any more).
    if (!event.relatedTarget) pointAt(null);
  };
  // The chart scrolls under a still pointer (wheel, its scrollbar): the day under it changed.
  const onScroll = () => {
    if (pointer) requestAnimationFrame(() => pointAt(pointer));
  };
  const hideCursor = () => pointAt(null);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('wheel', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  document.addEventListener('pointerout', onPointerOut);
  window.addEventListener('blur', hideCursor);

  return () => {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('wheel', onScroll);
    window.removeEventListener('scroll', onScroll, { capture: true });
    document.removeEventListener('pointerout', onPointerOut);
    window.removeEventListener('blur', hideCursor);
    clearTimeout(cursorTimer);
  };
}
