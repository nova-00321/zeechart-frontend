import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';
import Slider from './Slider';

/*
 * Zoom control: [−] ——●—— [+] 100%. Compose it into a chart toolbar.
 *
 *   const [zoom, setZoom] = useState(100);
 *   <ZoomSlider value={zoom} onChange={setZoom} />
 *
 * `value` is a percentage (0–100 by default, 2% per step). Press and hold − / +
 * to keep zooming; releasing, leaving the button or reaching a limit stops it.
 * Clicking the percentage resets to `defaultValue` (100%).
 */

interface ZoomSliderProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Granularity of the slider itself. */
  step?: number;
  /** How far each − / + press (or repeat tick) moves. */
  buttonStep?: number;
  /** Value restored by clicking the percentage. */
  defaultValue?: number;
  disabled?: boolean;
  className?: string;
}

/** A held press steps once at once, then repeats after this pause. */
const HOLD_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 60;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

interface HoldRepeatOptions {
  direction: 1 | -1;
  value: number;
  min: number;
  max: number;
  buttonStep: number;
  onChange: (value: number) => void;
}

/**
 * Pointer handlers for a − / + button: one step on press, then repeated steps
 * while it stays held. Repeats stop on release, when the pointer is lost, or
 * at the limit. Keyboard activation (Enter/Space) is a plain click: one step.
 */
function useHoldRepeat({ direction, value, min, max, buttonStep, onChange }: HoldRepeatOptions) {
  // Latest props, read only from handlers/timers. `current` is also advanced
  // on each tick so repeats never start from a value that hasn't re-rendered.
  const latest = useRef({ value, min, max, buttonStep, onChange });
  const delayTimer = useRef<number>(undefined);
  const repeatTimer = useRef<number>(undefined);

  useEffect(() => {
    latest.current = { value, min, max, buttonStep, onChange };
  });

  const stop = useCallback(() => {
    window.clearTimeout(delayTimer.current);
    window.clearInterval(repeatTimer.current);
  }, []);

  // Never leave a timer running after the component unmounts.
  useEffect(() => stop, [stop]);

  /** Apply one step. Returns true while further steps are possible. */
  const step = useCallback(() => {
    const { value: current, min, max, buttonStep, onChange } = latest.current;
    const next = clamp(current + direction * buttonStep, min, max);
    if (next === current) return false;
    latest.current.value = next;
    onChange(next);
    return next !== (direction === 1 ? max : min);
  }, [direction]);

  return {
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return;
      stop();
      // Keep receiving pointerup even if the pointer slides off the button.
      event.currentTarget.setPointerCapture(event.pointerId);
      if (!step()) return;
      delayTimer.current = window.setTimeout(() => {
        repeatTimer.current = window.setInterval(() => {
          if (!step()) stop();
        }, REPEAT_INTERVAL_MS);
      }, HOLD_DELAY_MS);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    // detail === 0 means keyboard (pointer clicks were already handled above).
    onClick: (event: MouseEvent) => {
      if (event.detail === 0) step();
    },
    // A touch long-press would otherwise open the browser's context menu.
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
  };
}

export default function ZoomSlider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 2,
  buttonStep = 2,
  defaultValue = 100,
  disabled,
  className = '',
}: ZoomSliderProps) {
  const set = (next: number) => onChange(clamp(next, min, max));

  const holdOptions = { value, min, max, buttonStep, onChange };
  const zoomOut = useHoldRepeat({ ...holdOptions, direction: -1 });
  const zoomIn = useHoldRepeat({ ...holdOptions, direction: 1 });

  return (
    <div role="group" aria-label="Zoom" className={`flex min-w-0 items-center gap-2 ${className}`}>
      <button
        type="button"
        className="btn touch-none btn-sm btn-ghost btn-icon select-none"
        aria-label="Zoom out"
        disabled={disabled || value <= min}
        {...zoomOut}
      >
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M3 8h10" />
        </svg>
      </button>

      <Slider
        // Narrower when there is no room (a phone), down to a short track.
        className="w-36 min-w-16 shrink"
        aria-label="Zoom level"
        value={value}
        onValueChange={set}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        valueText={`${value}%`}
      />

      <button
        type="button"
        className="btn touch-none btn-sm btn-ghost btn-icon select-none"
        aria-label="Zoom in"
        disabled={disabled || value >= max}
        {...zoomIn}
      >
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M8 3v10M3 8h10" />
        </svg>
      </button>

      <button
        type="button"
        className="btn min-w-12 font-mono tabular-nums btn-sm btn-ghost"
        aria-label={`Zoom ${value}%. Reset to ${defaultValue}%`}
        disabled={disabled || value === defaultValue}
        onClick={() => set(defaultValue)}
      >
        {value}%
      </button>
    </div>
  );
}
