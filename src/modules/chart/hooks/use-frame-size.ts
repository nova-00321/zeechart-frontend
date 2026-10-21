import { useEffect, useState, type RefObject } from 'react';
import { HEADER_HEIGHT, tableWidth } from '../lib/layout/chart-dimensions';
import { PHONE_QUERY } from './use-media-query';

/**
 * The chart frame's size: how many rows fit in it (empty rows are added after the tasks up to that
 * many, so the grid reaches the bottom instead of stopping under the last task), and the width the
 * timeline has beside the task list (the most zoomed-out view fits a year in it).
 */
export function useFrameSize(frameRef: RefObject<HTMLDivElement | null>, rowHeight: number) {
  const [frameHeight, setFrameHeight] = useState(0);
  const [timelineWidth, setTimelineWidth] = useState(0);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const measure = () => {
      setFrameHeight(frame.clientHeight);
      setTimelineWidth(frame.clientWidth - tableWidth());
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    // Going to or from a phone width hides or shows the list, and the frame itself may not resize.
    const phone = window.matchMedia(PHONE_QUERY);
    phone.addEventListener('change', measure);
    return () => {
      observer.disconnect();
      phone.removeEventListener('change', measure);
    };
  }, [frameRef]);
  const fitRows = Math.max(0, Math.ceil((frameHeight - HEADER_HEIGHT) / rowHeight));
  return { fitRows, timelineWidth };
}
