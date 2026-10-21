import { DAY_MS } from '../../../shared/utils/date';
import { memo, useMemo, useState, type ReactNode } from 'react';
import DateRangePicker, { type DateRange } from '../../../shared/ui/components/DateRangePicker';
import { toIsoDate } from '../../../shared/utils/date';
import Tooltip from '../../../shared/ui/components/Tooltip';
import ZoomSlider from '../../../shared/ui/components/ZoomSlider';
import { projectArchived, useAppStore } from '../../../shared/store/app-store';
import { DEFAULT_ZOOM } from '../chart-view-slice';
import {
  ExpandIcon,
  FlagIcon,
  LockIcon,
  MagnetIcon,
  RowsIcon,
  ShareIcon,
  TodayIcon,
  ZoomInIcon,
} from '../../../shared/icons/icons';
import { effectiveRange, GRANULARITY_LABEL, type Granularity } from '../lib/layout/chart-view';
import { LiveMembers, ownsSelected } from '../../live-sync';
import { MembersPanel } from '../../members';
import { RevisionPanel, UndoRedo } from '../../revisions';

// The toolbar above the chart. Zoom, the date range and "jump to today" work on the chart through
// the store (see chart-view-slice.ts), and so do the switches: Snap, Events, Lock (nothing in the
// chart can be changed) and Half (rows half as tall). Share, on the left, turns this tab's live
// updates on and off (live-sync/live-sync.ts).

/** "7 months (212 days)" for the span between two dates. */
function describeSpan(range: DateRange | undefined) {
  if (!range?.from || !range.to) return 'Pick both dates';
  const days = Math.max(1, Math.round((range.to.getTime() - range.from.getTime()) / DAY_MS));
  const months = Math.round(days / 30.4);
  return months >= 1
    ? `${months} ${months === 1 ? 'month' : 'months'} (${days} days)`
    : `${days} ${days === 1 ? 'day' : 'days'}`;
}

const sameRange = (a: DateRange | undefined, b: DateRange | undefined) =>
  a?.from?.getTime() === b?.from?.getTime() && a?.to?.getTime() === b?.to?.getTime();

const parseIso = (iso: string) => {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

// An icon and its name, laid out like the switches beside it, but a plain button: it does
// something once when pressed.
function ToolButton({
  icon,
  label,
  tip,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  tip: string;
  onClick: () => void;
}) {
  return (
    <Tooltip content={tip}>
      <button
        type="button"
        aria-label={tip}
        onClick={onClick}
        className="flex w-14 shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-ink-muted transition-colors hover:bg-hover hover:text-ink"
      >
        <span className="grid size-7 place-items-center rounded-lg bg-field">{icon}</span>
        <span className="text-caption leading-none font-medium">{label}</span>
        <span aria-hidden className="h-1.5 w-6" />
      </button>
    </Tooltip>
  );
}

// An icon, its name, and a small switch under it; on = green. A muted (disabled) one is grey and
// can't be switched.
function ToolSwitch({
  icon,
  label,
  checked,
  onChange,
  disabled = false,
}: {
  icon: ReactNode;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const on = checked && !disabled;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex w-14 shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
        disabled
          ? 'cursor-not-allowed text-ink-faint opacity-60'
          : on
            ? 'bg-accent-soft text-accent-strong'
            : 'text-ink-muted hover:bg-hover'
      }`}
    >
      <span
        className={`grid size-7 place-items-center rounded-lg ${on ? 'bg-accent text-card' : 'bg-field'}`}
      >
        {icon}
      </span>
      <span className="text-caption leading-none font-medium">{label}</span>
      <span
        aria-hidden
        className={`h-1.5 w-6 rounded-full ${on ? 'bg-accent' : 'bg-line-strong'}`}
      />
    </button>
  );
}

type ToolId = 'snap' | 'events' | 'lock' | 'half';
const TOOLS: { id: ToolId; label: string; icon: ReactNode }[] = [
  { id: 'snap', label: 'Snap', icon: <MagnetIcon /> },
  { id: 'events', label: 'Events', icon: <FlagIcon /> },
  { id: 'lock', label: 'Lock', icon: <LockIcon /> },
  { id: 'half', label: 'Half', icon: <RowsIcon /> },
];

interface ChartControlBarProps {
  /** Scroll the timeline to today (the chart lengthens its range first if today is outside). */
  onJumpToToday: () => void;
  /** What the chart counts in at this zoom (it depends on the width of the screen too). */
  granularity: Granularity;
}

function ChartControlBar({ onJumpToToday, granularity }: ChartControlBarProps) {
  const tasks = useAppStore((state) => state.tasks);
  const zoom = useAppStore((state) => state.zoom);
  const setZoom = useAppStore((state) => state.setZoom);
  const visibleRange = useAppStore((state) => state.visibleRange);
  const setVisibleRange = useAppStore((state) => state.setVisibleRange);
  // The Events switch is shared with the chart (it shows or hides the Events row).
  const showEvents = useAppStore((state) => state.showEvents);
  const setShowEvents = useAppStore((state) => state.setShowEvents);
  // So is the Snap switch (a dragged bar snaps to the other tasks' edges).
  const snapEnabled = useAppStore((state) => state.snapEnabled);
  const setSnapEnabled = useAppStore((state) => state.setSnapEnabled);
  const chartLocked = useAppStore((state) => state.chartLocked);
  const setChartLocked = useAppStore((state) => state.setChartLocked);
  // A viewer's chart is always read-only: a Lock switch would do nothing for them. An archived
  // project is read-only for everyone: its Lock is shown muted (it can't be switched off).
  const viewer = useAppStore(
    (state) =>
      state.projects.find((project) => project.id === state.selectedProjectId)?.role === 'viewer',
  );
  const archived = useAppStore(projectArchived);
  const halfRows = useAppStore((state) => state.halfRows);
  const liveSharing = useAppStore((state) => state.liveSharing);
  const setLiveSharing = useAppStore((state) => state.setLiveSharing);
  // Someone else's project on screen: it is always live for you, so the Share switch isn't shown.
  const invited = useAppStore((state) => state.selectedProjectId !== null && !ownsSelected(state));
  const setHalfRows = useAppStore((state) => state.setHalfRows);
  const switches: Record<ToolId, { checked: boolean; set: (checked: boolean) => void }> = {
    snap: { checked: snapEnabled, set: setSnapEnabled },
    events: { checked: showEvents, set: setShowEvents },
    lock: { checked: chartLocked, set: setChartLocked },
    half: { checked: halfRows, set: setHalfRows },
  };

  // The range the chart shows now, and the one being edited in the picker. Apply is available once
  // they differ. An edit belongs to the range it started from: when the chart's range changes by
  // itself (fit, jump to today, another project) the picker shows the new one.
  const events = useAppStore((state) => state.events);
  const applied = useMemo(
    () => effectiveRange(tasks, visibleRange, events),
    [tasks, visibleRange, events],
  );
  const appliedKey = `${applied.startTime}|${applied.endTime}`;
  const appliedRange = useMemo<DateRange>(
    () => ({ from: parseIso(applied.startTime), to: parseIso(applied.endTime) }),
    [applied],
  );
  const [edit, setEdit] = useState<{ range: DateRange | undefined; base: string } | null>(null);
  const editing = edit !== null && edit.base === appliedKey;
  const shown = editing ? edit.range : appliedRange;
  const complete = Boolean(shown?.from && shown.to);

  return (
    <div
      role="toolbar"
      data-cursor-anchor="chart:toolbar"
      aria-label="Chart controls"
      // Wraps on a narrow screen instead of pushing the controls out of sight.
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-card-x py-2"
    >
      {/* On the left, by itself: whether this tab shows others' changes as they happen (owners). */}
      {!invited && (
        <Tooltip
          content={
            liveSharing
              ? "Sharing: others' changes appear as they happen"
              : "Not sharing: others' changes don't appear until you turn this on"
          }
        >
          <span className="shrink-0">
            <ToolSwitch
              icon={<ShareIcon />}
              label="Share"
              checked={liveSharing}
              onChange={setLiveSharing}
            />
          </span>
        </Tooltip>
      )}
      {/* Who has the project open right now (while sharing), and the members panel. */}
      <LiveMembers />
      <MembersPanel />
      <RevisionPanel />
      <UndoRedo />
      {/* On a phone: a line of its own, so the zoom and the dates have the whole width. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-4 gap-y-2 max-md:basis-full">
        <div className="flex max-w-full min-w-0 items-center gap-1 rounded-full border border-line bg-card py-1 pr-3 pl-4">
          <span className="text-accent-strong">
            <ZoomInIcon />
          </span>
          <ZoomSlider
            value={zoom}
            onChange={setZoom}
            defaultValue={DEFAULT_ZOOM}
            className="pl-1"
          />
          <span className="w-12 text-caption text-ink-muted" aria-live="polite">
            {GRANULARITY_LABEL[granularity]}
          </span>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <DateRangePicker
            value={shown}
            onChange={(range) => setEdit({ range, base: appliedKey })}
            className="input-sm"
            fieldClassName="w-auto"
          />
          <span className="text-caption text-ink-muted">{describeSpan(shown)}</span>
          <button
            type="button"
            className="btn btn-primary btn-sm btn-pill"
            disabled={!complete || !editing || sameRange(shown, appliedRange)}
            onClick={() => {
              if (!shown?.from || !shown.to) return;
              setVisibleRange({ startTime: toIsoDate(shown.from), endTime: toIsoDate(shown.to) });
              setEdit(null);
            }}
          >
            Apply
          </button>
          <Tooltip content="Fit to the tasks">
            <button
              type="button"
              aria-label="Fit the range to the tasks"
              className="btn btn-secondary btn-sm btn-icon"
              onClick={() => {
                setVisibleRange(null);
                setEdit(null);
              }}
            >
              <ExpandIcon />
            </button>
          </Tooltip>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <ToolButton
            icon={<TodayIcon />}
            label="Today"
            tip="Jump to today"
            onClick={onJumpToToday}
          />
          {TOOLS.filter((tool) => !viewer || tool.id !== 'lock').map((tool) =>
            tool.id === 'lock' && archived ? (
              <Tooltip key={tool.id} content="Archived: reopen the project to edit">
                <span className="inline-flex">
                  <ToolSwitch
                    icon={tool.icon}
                    label={tool.label}
                    checked
                    disabled
                    onChange={switches.lock.set}
                  />
                </span>
              </Tooltip>
            ) : (
              <ToolSwitch
                key={tool.id}
                icon={tool.icon}
                label={tool.label}
                checked={switches[tool.id].checked}
                onChange={switches[tool.id].set}
              />
            ),
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(ChartControlBar);
