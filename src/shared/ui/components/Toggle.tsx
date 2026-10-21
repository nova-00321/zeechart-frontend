import { Switch } from 'radix-ui';
import { useId, type ReactNode } from 'react';

/*
 * On/off switch (Radix Switch: role="switch", Space/Enter toggle, aria-checked).
 *
 *   <Toggle label="Show weekends" checked={on} onCheckedChange={setOn} />
 *   <Toggle aria-label="Lock chart" checked={locked} onCheckedChange={setLocked} />
 *
 * Use a visible `label` when possible; otherwise `aria-label` is required.
 * Toggles apply immediately; for choices confirmed with a Save button, use a checkbox.
 */

interface ToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  /** Muted helper text under the label. */
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

export default function Toggle({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  id,
  className = '',
  'aria-label': ariaLabel,
}: ToggleProps) {
  const generated = useId();
  const switchId = id ?? generated;
  const descriptionId = description ? `${switchId}-description` : undefined;

  const control = (
    <Switch.Root
      id={switchId}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={label ? undefined : ariaLabel}
      aria-describedby={descriptionId}
      className={label ? 'switch mt-0.5' : `switch ${className}`}
    >
      <Switch.Thumb className="switch-thumb" />
    </Switch.Root>
  );

  if (!label) return control;

  return (
    <div className={`flex items-start gap-2.5 ${className}`}>
      {control}
      <div className="flex flex-col gap-0.5">
        <label
          htmlFor={switchId}
          className={`text-body text-ink ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
        >
          {label}
        </label>
        {description && (
          <p id={descriptionId} className="field-hint">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
