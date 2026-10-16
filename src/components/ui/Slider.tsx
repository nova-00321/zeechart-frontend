import { Slider as RadixSlider } from 'radix-ui';

/*
 * Single-value slider (Radix Slider: role="slider", arrow keys, Home/End,
 * PageUp/PageDown, pointer drag, touch).
 *
 *   <Slider aria-label="Opacity" value={opacity} onValueChange={setOpacity} min={0} max={100} />
 *
 * `aria-label` is required: there is no visible label inside the control.
 * Pass `valueText` when the raw number isn't meaningful to a screen reader
 * (e.g. "150%" for a zoom of 150).
 */

interface SliderProps {
  value: number;
  onValueChange: (value: number) => void;
  /** Fires once when the user releases the thumb (good for expensive updates). */
  onValueCommit?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  'aria-label': string;
  /** Spoken value, e.g. "150%". */
  valueText?: string;
  className?: string;
}

export default function Slider({
  value,
  onValueChange,
  onValueCommit,
  min = 0,
  max = 100,
  step = 1,
  disabled,
  'aria-label': ariaLabel,
  valueText,
  className = '',
}: SliderProps) {
  return (
    <RadixSlider.Root
      className={`slider ${className}`}
      value={[value]}
      // One thumb: Radix answers [value]. Nothing is passed on if it ever answers none.
      onValueChange={([next]) => next !== undefined && onValueChange(next)}
      onValueCommit={
        onValueCommit ? ([next]) => next !== undefined && onValueCommit(next) : undefined
      }
      min={min}
      max={max}
      step={step}
      disabled={disabled}
    >
      <RadixSlider.Track className="slider-track">
        <RadixSlider.Range className="slider-range" />
      </RadixSlider.Track>
      <RadixSlider.Thumb
        className="slider-thumb"
        aria-label={ariaLabel}
        aria-valuetext={valueText}
      />
    </RadixSlider.Root>
  );
}
