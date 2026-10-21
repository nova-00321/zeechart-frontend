import { useEffect, useRef } from 'react';

/**
 * Where the pointer is. The chart reports a link gesture without coordinates, so the place of the
 * drop (or of the click on a line) is the last position seen; a row drag reads it too.
 */
export function usePointer() {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const track = (event: MouseEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener('mousemove', track, true);
    window.addEventListener('mousedown', track, true);
    return () => {
      window.removeEventListener('mousemove', track, true);
      window.removeEventListener('mousedown', track, true);
    };
  }, []);
  return pointer;
}
