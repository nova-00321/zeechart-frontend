import { DAY_MS } from '../../utils/date';
import { Popover } from 'radix-ui';
import { useId, useState, type ReactNode } from 'react';
import { DayPicker, type DateRange, type Matcher } from 'react-day-picker';
import { addMonths, startOfToday } from '../../utils/date';
import {
  CALENDAR_CLASSES,
  formatDate,
  limitsToMatchers,
  RANGE_MODIFIER_CLASSES,
  rangeModifiers,
} from '../lib/calendar';
import CalendarIcon from './CalendarIcon';
import Field from './Field';
import { useFieldIds } from '../hooks/use-field-ids';

/*
 * Date range picker: a pill trigger showing "start → end" that opens two
 * separate calendars, "Start date" and "End date". Each has its own month
 * navigation (‹ ›), so start and end can be months or years apart, and each
 * pick updates the value right away. Done / Esc / outside click closes.
 *
 * The end can't be before the start: the end calendar disables days before
 * the start, and the start calendar disables days after the end. There is no
 * other limit unless minDate / maxDate are passed.
 *
 *   import { defaultDateRange } from '../lib/calendar';
 *   const [range, setRange] = useState(defaultDateRange); // today → one month later
 *   <DateRangePicker label="Task dates" value={range} onChange={setRange} />
 */

export type { DateRange };

interface DateRangePickerProps {
  value: DateRange | undefined;
  /** Called on every pick; `to` stays undefined until an end date is chosen. */
  onChange: (range: DateRange) => void;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  startPlaceholder?: string;
  endPlaceholder?: string;
  disabled?: boolean;
  minDate?: Date;
  maxDate?: Date;
  id?: string;
  className?: string;
  fieldClassName?: string;
}

/** "32 days" (inclusive), or what's still missing. */
function summarize(range: DateRange | undefined) {
  if (!range?.from) return 'Pick a start date';
  if (!range.to) return 'Pick an end date';
  const days = Math.round((range.to.getTime() - range.from.getTime()) / DAY_MS) + 1;
  return days === 1 ? '1 day' : `${days} days`;
}

interface CalendarPaneProps {
  heading: string;
  date: Date | undefined;
  onPick: (date: Date) => void;
  month: Date;
  onMonthChange: (month: Date) => void;
  disabled: Matcher[];
  range: DateRange | undefined;
  autoFocus?: boolean;
}

/** One labelled calendar with its own month navigation. */
function CalendarPane({
  heading,
  date,
  onPick,
  month,
  onMonthChange,
  disabled,
  range,
  autoFocus,
}: CalendarPaneProps) {
  const headingId = useId();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <span id={headingId} className="field-label">
          {heading}
        </span>
        <span className="text-caption text-ink">{date ? formatDate(date) : '—'}</span>
      </div>
      <DayPicker
        mode="single"
        required
        selected={date}
        onSelect={onPick}
        month={month}
        onMonthChange={onMonthChange}
        disabled={disabled}
        modifiers={rangeModifiers(range)}
        modifiersClassNames={RANGE_MODIFIER_CLASSES}
        classNames={CALENDAR_CLASSES}
        showOutsideDays={false}
        autoFocus={autoFocus}
        aria-labelledby={headingId}
      />
    </div>
  );
}

export default function DateRangePicker({
  value,
  onChange,
  label,
  hint,
  error,
  startPlaceholder = 'Start date',
  endPlaceholder = 'End date',
  disabled,
  minDate,
  maxDate,
  id,
  className = '',
  fieldClassName,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  // Month shown by each calendar. Set when the popup opens, then each one is
  // navigated independently.
  const [startMonth, setStartMonth] = useState<Date>(startOfToday);
  const [endMonth, setEndMonth] = useState<Date>(() => addMonths(startOfToday(), 1));
  const ids = useFieldIds({ id, hasHint: Boolean(hint), hasError: Boolean(error) });

  const from = value?.from;
  const to = value?.to;

  const handleOpenChange = (next: boolean) => {
    if (next) {
      const start = from ?? startOfToday();
      setStartMonth(start);
      setEndMonth(to ?? addMonths(start, 1));
    }
    setOpen(next);
  };

  const limits = limitsToMatchers(minDate, maxDate);
  const startDisabled: Matcher[] = to ? [...limits, { after: to }] : limits;
  const endDisabled: Matcher[] = from ? [...limits, { before: from }] : limits;

  return (
    <Field {...ids} label={label} hint={hint} error={error} className={fieldClassName}>
      <Popover.Root open={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger asChild>
          <button
            type="button"
            id={ids.fieldId}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={ids.describedBy}
            aria-haspopup="dialog"
            className={`flex input cursor-pointer items-center gap-2 text-left input-pill ${className}`}
          >
            <CalendarIcon />
            <span className="flex flex-1 items-center gap-1.5 truncate">
              <span className={from ? '' : 'text-ink-muted'}>
                {from ? formatDate(from) : startPlaceholder}
              </span>
              <span aria-hidden className="text-ink-muted">
                →
              </span>
              <span className="sr-only">to</span>
              <span className={to ? '' : 'text-ink-muted'}>
                {to ? formatDate(to) : endPlaceholder}
              </span>
            </span>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
            collisionPadding={8}
            // Let the start calendar focus its selected day (or today) instead of the panel.
            onOpenAutoFocus={(event) => event.preventDefault()}
            className="surface-popover"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:gap-6">
              <CalendarPane
                heading="Start date"
                date={from}
                onPick={(day) => onChange({ from: day, to })}
                month={startMonth}
                onMonthChange={setStartMonth}
                disabled={startDisabled}
                range={value}
                autoFocus
              />
              <CalendarPane
                heading="End date"
                date={to}
                onPick={(day) => onChange({ from, to: day })}
                month={endMonth}
                onMonthChange={setEndMonth}
                disabled={endDisabled}
                range={value}
              />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
              <p className="text-caption text-ink-muted" aria-live="polite">
                {summarize(value)}
              </p>
              <Popover.Close asChild>
                <button type="button" className="btn btn-primary btn-sm">
                  Done
                </button>
              </Popover.Close>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}
