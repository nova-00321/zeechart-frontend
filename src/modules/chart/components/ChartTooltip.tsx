import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { chartHover } from '../lib/interactions/chart-hover';
import { durationDays, formatDay } from '../../../shared/utils/date';

// Shown next to the pointer while it is over a bar: name, dates and progress. It is drawn by the
// page (not the chart) so it uses the same look as every other tooltip, and it ignores the
// pointer so it never gets in the way of dragging.
export default function ChartTooltip() {
  // Listens to the hover store itself, so the chart board does not render again on each mouse move.
  const hover = useSyncExternalStore(chartHover.subscribe, chartHover.get, () => null);
  if (!hover) return null;
  const { task, x, y } = hover;
  const isMilestone = task.type === 'milestone';
  const days = durationDays(task);

  return createPortal(
    <div
      role="tooltip"
      className="surface-tooltip fixed"
      // Below and to the right of the pointer, kept inside the window.
      style={{
        left: Math.min(x + 14, window.innerWidth - 260),
        top: Math.min(y + 18, window.innerHeight - 90),
      }}
    >
      <p className="font-semibold">{task.name}</p>
      <p className="tabular-nums">
        {isMilestone
          ? formatDay(task.startDate)
          : `${formatDay(task.startDate)} – ${formatDay(task.endDate)} (${days} ${days === 1 ? 'day' : 'days'})`}
      </p>
      {!isMilestone && <p className="tabular-nums">Progress: {task.progress}%</p>}
    </div>,
    document.body,
  );
}
