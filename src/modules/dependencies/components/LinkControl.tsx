import { clamp } from '../../../shared/utils/number';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Dependency, UpdateDependencyDto } from '../../../shared/api/types';
import Tooltip from '../../../shared/ui/components/Tooltip';
import { TrashIcon } from '../../../shared/icons/icons';
import { DEPENDENCY_TYPES, MAX_LAG_DAYS } from '../lib/dependency-format';

// The small control of a link, opened by clicking its line (or right-clicking it): pick how the two
// tasks are tied, set the lag, or remove the link. The chart draws on a canvas, so this is a normal
// element placed at the pointer.

export interface LinkControlState {
  link: Dependency;
  /** Names of the two tasks, to say which link this is. */
  fromName: string;
  toName: string;
  /** Where it was opened (the click on the line), in pixels on screen. */
  x: number;
  y: number;
}

interface LinkControlProps {
  control: LinkControlState;
  /** Save a new type and/or lag. */
  onUpdate: (patch: UpdateDependencyDto) => void;
  onRemove: () => void;
  onClose: () => void;
}

const WIDTH = 288;
const HEIGHT = 190;

export default function LinkControl({ control, onUpdate, onRemove, onClose }: LinkControlProps) {
  const { link } = control;
  const ref = useRef<HTMLDivElement>(null);
  // The lag is typed, so it is kept as text until it is saved (Enter, or leaving the field).
  const [lag, setLag] = useState(String(link.lagDays));
  const saveLag = () => {
    const days = Math.trunc(Number(lag));
    if (lag.trim() === '' || !Number.isFinite(days)) return setLag(String(link.lagDays));
    const clamped = clamp(days, -MAX_LAG_DAYS, MAX_LAG_DAYS);
    setLag(String(clamped));
    if (clamped !== link.lagDays) onUpdate({ lagDays: clamped });
  };

  // A press outside unmounts the control before the field can blur, so it saves the lag itself.
  const saveRef = useRef(saveLag);
  useEffect(() => {
    saveRef.current = saveLag;
  });
  // Closes on Escape and on a press outside (the chart's canvas swallows clicks, so listen on the
  // window in the capture phase).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    const onPress = (event: MouseEvent) => {
      if (ref.current?.contains(event.target as Node)) return;
      saveRef.current();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPress, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPress, true);
    };
  }, [onClose]);

  const selected = DEPENDENCY_TYPES.find((option) => option.value === link.type);

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label="Link"
      className="fixed surface-popover flex flex-col gap-2 !p-2.5"
      style={{
        width: WIDTH,
        left: Math.max(8, Math.min(control.x + 8, window.innerWidth - WIDTH - 8)),
        top: Math.max(8, Math.min(control.y + 8, window.innerHeight - HEIGHT - 8)),
      }}
    >
      <p
        className="truncate text-caption text-ink-muted"
        title={`${control.fromName} → ${control.toName}`}
      >
        {control.fromName} → {control.toName}
      </p>

      <div role="radiogroup" aria-label="Link type" className="grid grid-cols-4 gap-1">
        {DEPENDENCY_TYPES.map((option) => {
          const active = option.value === link.type;
          return (
            <Tooltip key={option.value} content={option.label} side="top">
              <button
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={option.label}
                className={`h-8 rounded-md border text-body font-semibold ${
                  active
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line text-ink-muted hover:bg-hover hover:text-ink'
                }`}
                onClick={() => !active && onUpdate({ type: option.value })}
              >
                {option.value}
              </button>
            </Tooltip>
          );
        })}
      </div>
      <p className="text-caption text-ink-muted">{selected?.label}</p>

      <div className="flex items-center gap-2">
        <label className="flex flex-1 items-center gap-2 text-caption text-ink-muted">
          Lag
          <input
            type="number"
            inputMode="numeric"
            className="input w-20 input-sm"
            min={-MAX_LAG_DAYS}
            max={MAX_LAG_DAYS}
            value={lag}
            aria-label="Lag in days (negative: the tasks may overlap)"
            onChange={(event) => setLag(event.target.value)}
            onBlur={saveLag}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              saveLag();
              onClose();
            }}
          />
          days
        </label>
        <Tooltip content="Remove link" side="top">
          <button
            type="button"
            aria-label="Remove link"
            className="btn btn-sm btn-outline-danger btn-icon"
            onClick={() => {
              onClose();
              onRemove();
            }}
          >
            <TrashIcon />
          </button>
        </Tooltip>
      </div>
    </div>,
    document.body,
  );
}
