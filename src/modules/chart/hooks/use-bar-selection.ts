import { useEffect, useRef } from 'react';
import { useAppStore } from '../../../shared/store/app-store';
import { chartHover } from '../lib/interactions/chart-hover';
import { actOnBadge, isOverBadge, updateBadgeHover } from '../lib/konva-patches/chart-konva';
import { isLocked } from '../lib/layout/chart-dimensions';
import { isFiller, type ChartItem } from '../lib/layout/chart-data';

interface BarSelection {
  instanceOf: () => { render?: () => void } | undefined;
  /** Lets go of the selected lines (see useLinkSelection). */
  clearLinks: () => void;
  /** Whether a line was picked out a moment ago. */
  justSelectedLink: () => boolean;
  /** A press on empty grid starts a pan (see useGridPan). */
  startPan: (event: React.MouseEvent) => void;
  setEditingId: (id: string | null) => void;
}

/**
 * Selecting bars, and pointing at them. The selected bars are the checked tasks of the store, the
 * same ones the task board shows checked: a click selects a task (with Ctrl, Cmd or Shift it adds
 * it, or takes it out), a click on empty chart lets go, a double-click opens the editor. Hovering a
 * bar shows its tooltip (chart-hover.ts). The lag badges on the lines take a press before what is
 * under them.
 */
export function useBarSelection({
  instanceOf,
  clearLinks,
  justSelectedLink,
  startPan,
  setEditingId,
}: BarSelection) {
  // The chart moves and resizes bars itself (snapping to whole days, never past the other end,
  // at least one day long) and reports the result when the pointer is released.
  // The hovered bar lives in chart-hover.ts, not here: see there.
  useEffect(() => () => chartHover.set(null), []);
  // The selected bars are kept in a ref and the chart is repainted when they change: changing the
  // options instead would rebuild the whole chart between the two clicks of a double-click.
  const checkedIds = useAppStore((state) => state.checkedTaskIds);
  const checkedRef = useRef<ReadonlySet<string>>(new Set());
  const lastBarClick = useRef(0);
  useEffect(() => {
    checkedRef.current = new Set(checkedIds);
    instanceOf()?.render?.();
  }, [checkedIds, instanceOf]);

  const onClickSlider = (event: MouseEvent, item: ChartItem) => {
    if (isFiller(item)) return;
    lastBarClick.current = event.timeStamp;
    clearLinks();
    const { checkedTaskIds, setCheckedTaskIds } = useAppStore.getState();
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      setCheckedTaskIds(
        checkedTaskIds.includes(item.id)
          ? checkedTaskIds.filter((id) => id !== item.id)
          : [...checkedTaskIds, item.id],
      );
    } else {
      setCheckedTaskIds([item.id]);
    }
  };
  // A click on empty chart (the canvas, not the task list) clears the selection. Not a click on a
  // bar (told apart by its timestamp), and not the click that ends a drag (the pointer moved).
  const pressedAt = useRef({ x: 0, y: 0 });
  const rememberPress = (event: React.MouseEvent) => {
    // A lag badge has priority over what is under it: no pan, no bar or line press.
    if (isOverBadge(event)) {
      event.stopPropagation();
      event.nativeEvent.stopPropagation();
      return;
    }
    pressedAt.current = { x: event.clientX, y: event.clientY };
    startPan(event);
  };
  // The pointer moving over the timeline, seen before the chart sees it. Over a lag badge the chart
  // does not get it, so the line that runs under the badge is not hovered instead of the badge's.
  const holdBadgePriority = (event: React.MouseEvent) => {
    if (updateBadgeHover(event)) {
      event.stopPropagation();
      event.nativeEvent.stopPropagation();
    }
  };
  // A click or right-click on a badge is one on its link.
  const clickBadge = (event: React.MouseEvent, type: 'click' | 'contextmenu') => {
    if (!actOnBadge(event.nativeEvent, type)) return;
    event.stopPropagation();
    event.nativeEvent.stopPropagation();
    if (type === 'contextmenu') event.preventDefault();
  };
  const clearOnEmptyClick = (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).tagName !== 'CANVAS') return;
    if (event.nativeEvent.timeStamp === lastBarClick.current) return;
    if (Math.hypot(event.clientX - pressedAt.current.x, event.clientY - pressedAt.current.y) > 4)
      return;
    // The click that selected a line reaches here too; a click anywhere else lets go of the line.
    if (!justSelectedLink()) clearLinks();
    const { checkedTaskIds, setCheckedTaskIds } = useAppStore.getState();
    if (checkedTaskIds.length > 0) setCheckedTaskIds([]);
  };
  // Double-click opens the editor.
  const openEditor = (event: MouseEvent, item: ChartItem) => {
    if (isFiller(item) || isLocked()) return;
    event.preventDefault();
    chartHover.set(null);
    setEditingId(item.id);
  };
  const onEnterSlider = (event: MouseEvent, item: ChartItem) => {
    if (isFiller(item)) return;
    chartHover.set({ task: item.task, x: event.clientX, y: event.clientY });
  };
  const onHoverSlider = (event: MouseEvent) => {
    chartHover.set((current) =>
      current ? { ...current, x: event.clientX, y: event.clientY } : current,
    );
  };
  const onLeaveSlider = () => chartHover.set(null);

  return {
    checkedRef,
    onClickSlider,
    rememberPress,
    holdBadgePriority,
    clickBadge,
    clearOnEmptyClick,
    openEditor,
    onEnterSlider,
    onHoverSlider,
    onLeaveSlider,
  };
}
