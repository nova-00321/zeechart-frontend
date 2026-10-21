import { Select as RadixSelect } from 'radix-ui';
import type { ReactNode } from 'react';
import Field from './Field';
import { useFieldIds } from '../hooks/use-field-ids';

/*
 * Form select: a field that shows the chosen value and opens a list of options.
 * (For a menu of actions, such as "Export", use Dropdown instead.) Radix handles the
 * keyboard (arrows, Home/End, type to jump, Enter, Esc), focus return and ARIA.
 *
 *   <Select
 *     label="Priority"
 *     value={priority}
 *     onValueChange={setPriority}
 *     options={[
 *       { value: 'low', label: 'Low' },
 *       { value: 'high', label: 'High' },
 *     ]}
 *   />
 *
 * Without label/hint/error it renders just the control; then pass aria-label.
 * The trigger uses the `input` class and the list uses `surface-menu`.
 */

export interface SelectOption<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

interface SelectProps<T extends string> {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  label?: ReactNode;
  hint?: ReactNode;
  /** Error message: shown in red with an icon, and marks the select invalid. */
  error?: ReactNode;
  /** Shown while `value` matches no option. */
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  /** Class for the trigger. */
  className?: string;
  /** Class for the wrapper (label + control + messages), e.g. width. */
  fieldClassName?: string;
  'aria-label'?: string;
}

export default function Select<T extends string>({
  value,
  onValueChange,
  options,
  label,
  hint,
  error,
  placeholder = 'Select…',
  disabled,
  id,
  className = '',
  fieldClassName,
  'aria-label': ariaLabel,
}: SelectProps<T>) {
  const ids = useFieldIds({ id, hasHint: Boolean(hint), hasError: Boolean(error) });
  const selected = options.find((option) => option.value === value);

  const select = (
    <RadixSelect.Root
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={disabled}
    >
      <RadixSelect.Trigger
        id={ids.fieldId}
        aria-label={label ? undefined : ariaLabel}
        aria-describedby={ids.describedBy}
        aria-invalid={error ? true : undefined}
        className={`flex input items-center justify-between gap-2 text-left data-[placeholder]:text-ink-muted ${className}`}
      >
        {/* Children replace Radix's own value display, so the label also shows before the list mounts. */}
        <RadixSelect.Value placeholder={placeholder}>
          <span className="truncate">{selected?.label}</span>
        </RadixSelect.Value>
        <RadixSelect.Icon asChild>
          <svg
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className="size-4 shrink-0 text-ink-muted"
          >
            <path d="M4 6l4 4 4-4" />
          </svg>
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          collisionPadding={8}
          // At least as wide as the trigger, so short options don't make a thin list.
          style={{ minWidth: 'var(--radix-select-trigger-width)' }}
          className="surface-menu"
        >
          <RadixSelect.Viewport>
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="menu-item pl-7"
              >
                <RadixSelect.ItemIndicator className="absolute left-2 inline-flex text-accent-strong">
                  <svg
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden
                  >
                    <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </RadixSelect.ItemIndicator>
                <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );

  if (!label && !hint && !error) return select;

  return (
    <Field {...ids} label={label} hint={hint} error={error} className={fieldClassName}>
      {select}
    </Field>
  );
}
