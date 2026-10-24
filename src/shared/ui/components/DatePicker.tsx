import { Popover } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { DayPicker } from 'react-day-picker';
import { CALENDAR_CLASSES, formatDate, limitsToMatchers } from '../lib/calendar';
import CalendarIcon from './CalendarIcon';
import Field from './Field';
import { useFieldIds } from '../hooks/use-field-ids';

/*
 * Single-date picker: an input-styled button that opens a calendar popup.
 * Radix Popover handles open/close, Esc, outside click and returning focus;
 * react-day-picker handles the calendar grid and its keyboard navigation
 * (arrows = day/week, PageUp/PageDown = month, Home/End = week start/end).
 *
 *   <DatePicker label="Due date" value={due} onChange={setDue} />
 *   <DatePicker value={start} onChange={setStart} minDate={today} />
 */

interface DatePickerProps {
  value: Date | undefined;
  /** Called with the picked date, or undefined when the selected day is clicked again. */
  onChange: (date: Date | undefined) => void;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  placeholder?: string;
  disabled?: boolean;
  /** Earliest / latest selectable day. */
  minDate?: Date;
  maxDate?: Date;
  id?: string;
  /** Class for the trigger button. */
  className?: string;
  /** Class for the wrapper (label + trigger + messages). */
  fieldClassName?: string;
}

export default function DatePicker({
  value,
  onChange,
  label,
  hint,
  error,
  placeholder = 'Select a date',
  disabled,
  minDate,
  maxDate,
  id,
  className = '',
  fieldClassName,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const ids = useFieldIds({ id, hasHint: Boolean(hint), hasError: Boolean(error) });

  return (
    <Field {...ids} label={label} hint={hint} error={error} className={fieldClassName}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            id={ids.fieldId}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={ids.describedBy}
            aria-haspopup="dialog"
            className={`flex input cursor-pointer items-center gap-2 text-left ${className}`}
          >
            <CalendarIcon />
            <span className={`flex-1 truncate ${value ? '' : 'text-ink-muted'}`}>
              {value ? formatDate(value) : placeholder}
            </span>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
            collisionPadding={8}
            // Let the calendar focus the selected day (or today) instead of the panel.
            onOpenAutoFocus={(event) => event.preventDefault()}
            className="surface-popover"
          >
            <DayPicker
              mode="single"
              selected={value}
              onSelect={(date) => {
                onChange(date);
                setOpen(false);
              }}
              defaultMonth={value ?? minDate}
              disabled={limitsToMatchers(minDate, maxDate)}
              autoFocus
              showOutsideDays
              classNames={CALENDAR_CLASSES}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}
