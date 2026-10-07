import { useState, type ReactNode } from 'react';
import { DateRangePicker, type DateRange } from '../../components/ui/DateRangePicker';
import Tooltip from '../../components/ui/Tooltip';
import { ZoomSlider } from '../../components/ui/ZoomSlider';
import {
  ExpandIcon,
  FlagIcon,
  LinkIcon,
  LockIcon,
  MagnetIcon,
  PercentIcon,
  RowsIcon,
  TodayIcon,
  ZoomInIcon,
} from '../TokenSample/icons';

// The toolbar above the chart. This is only the look for now (ticket #22 wires it up): the zoom
// slider, the date range and the tool switches do not change the chart yet. The slider is the
// project's ZoomSlider and the range is its DateRangePicker.

const DAY_MS = 86_400_000;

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

// An icon, its name, and a small switch under it; on = green.
function ToolSwitch({
  icon,
  label,
  checked,
  onChange,
}: {
  icon: ReactNode;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex w-14 shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
        checked ? 'bg-accent-soft text-accent-strong' : 'text-ink-muted hover:bg-hover'
      }`}
    >
      <span
        className={`grid size-7 place-items-center rounded-lg ${checked ? 'bg-accent text-card' : 'bg-field'}`}
      >
        {icon}
      </span>
      <span className="text-caption leading-none font-medium">{label}</span>
      <span
        aria-hidden
        className={`h-1.5 w-6 rounded-full ${checked ? 'bg-accent' : 'bg-line-strong'}`}
      />
    </button>
  );
}

const TOOLS = [
  { id: 'link', label: 'Link', icon: <LinkIcon />, on: false },
  { id: 'snap', label: 'Snap', icon: <MagnetIcon />, on: false },
  { id: 'today', label: 'Today', icon: <TodayIcon />, on: true },
  { id: 'events', label: 'Events', icon: <FlagIcon />, on: true },
  { id: 'lock', label: 'Lock', icon: <LockIcon />, on: false },
  { id: 'half', label: 'Half', icon: <RowsIcon />, on: false },
  { id: 'progress', label: 'Progress', icon: <PercentIcon />, on: false },
];

interface ChartControlBarProps {
  /** The first and last day of the range shown. Defaults to a range around today. */
  start?: Date;
  end?: Date;
}

export default function ChartControlBar({ start, end }: ChartControlBarProps) {
  const [initial] = useState<DateRange>(() => {
    const today = new Date();
    const from = start ?? new Date(today.getFullYear(), today.getMonth(), today.getDate() - 14);
    return { from, to: end ?? new Date(from.getFullYear(), from.getMonth(), from.getDate() + 212) };
  });
  // The range being edited, and the one last applied. Apply is available once they differ.
  const [draft, setDraft] = useState<DateRange | undefined>(initial);
  const [applied, setApplied] = useState<DateRange | undefined>(initial);
  const [zoom, setZoom] = useState(81);
  const [on, setOn] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(TOOLS.map((tool) => [tool.id, tool.on])),
  );
  const complete = Boolean(draft?.from && draft.to);

  return (
    <div
      role="toolbar"
      aria-label="Chart controls"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b border-line px-card-x py-2"
    >
      <div className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-card py-1 pr-3 pl-4">
        <span className="text-accent-strong">
          <ZoomInIcon />
        </span>
        <ZoomSlider value={zoom} onChange={setZoom} defaultValue={100} className="pl-1" />
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <DateRangePicker
          value={draft}
          onChange={setDraft}
          className="input-sm"
          fieldClassName="w-auto"
        />
        <span className="text-caption text-ink-muted">{describeSpan(draft)}</span>
        <button
          type="button"
          className="btn btn-primary btn-sm btn-pill"
          disabled={!complete || sameRange(draft, applied)}
          onClick={() => setApplied(draft)}
        >
          Apply
        </button>
        <Tooltip content="Fit to the tasks">
          <button
            type="button"
            aria-label="Fit the range to the tasks"
            className="btn btn-secondary btn-sm btn-icon"
          >
            <ExpandIcon />
          </button>
        </Tooltip>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {TOOLS.map((tool) => (
          <ToolSwitch
            key={tool.id}
            icon={tool.icon}
            label={tool.label}
            checked={on[tool.id] ?? false}
            onChange={(checked) => setOn((current) => ({ ...current, [tool.id]: checked }))}
          />
        ))}
      </div>
    </div>
  );
}
