import { RadioGroup } from 'radix-ui';
import { useId, type ReactNode } from 'react';

/*
 * Pick one color from a fixed set. Radix RadioGroup gives it radio semantics: one Tab stop,
 * arrow keys move the choice, and each swatch is announced by its name. The chosen swatch
 * gets a ring (a shape, so it reads without relying on color).
 *
 *   <ColorPalette label="Color" colors={TASK_COLORS} value={color} onValueChange={setColor} />
 *
 * `colors` are { name, value } pairs; `value` is the CSS color that is shown and returned.
 */

export interface PaletteColor {
  name: string;
  value: string;
}

interface ColorPaletteProps {
  colors: readonly PaletteColor[];
  value: string;
  onValueChange: (value: string) => void;
  label?: ReactNode;
  disabled?: boolean;
  /** Label and swatches on one line, with smaller swatches. Saves a row of height. */
  inline?: boolean;
  /** Class for the wrapper (label + swatches), e.g. a grid column span. */
  className?: string;
  'aria-label'?: string;
}

export default function ColorPalette({
  colors,
  value,
  onValueChange,
  label,
  disabled,
  inline = false,
  className = '',
  'aria-label': ariaLabel,
}: ColorPaletteProps) {
  const labelId = useId();

  return (
    <div className={`${inline ? 'flex items-center gap-3' : 'field'} ${className}`}>
      {label && (
        <span id={labelId} className={inline ? 'shrink-0 field-label' : 'field-label'}>
          {label}
        </span>
      )}
      <RadioGroup.Root
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : ariaLabel}
        className={
          inline ? 'flex flex-wrap gap-2 [--swatch-size:1.25rem]' : 'flex flex-wrap gap-2.5 py-1'
        }
      >
        {colors.map((color) => (
          <RadioGroup.Item
            key={color.value}
            value={color.value}
            aria-label={color.name}
            title={color.name}
            className="swatch"
            style={{ backgroundColor: color.value }}
          />
        ))}
      </RadioGroup.Root>
    </div>
  );
}
