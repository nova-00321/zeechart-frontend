import type { ClassNames, DateRange, Matcher, ModifiersClassNames } from 'react-day-picker';
import { pickedDayFormat } from './date-format';

// Shared calendar setup for DatePicker and DateRangePicker.
// react-day-picker's own CSS isn't loaded: every part is styled here with tokens.

/** "Oct 7, 2026": the day shown in a picker's field. */
export const formatDate = (date: Date) => pickedDayFormat.format(date);

/**
 * "YYYY-MM-DD" from the date's local year, month and day. (toISOString() converts to UTC first,
 * which can land on the previous day east of Greenwich and the next day west of it.)
 */
export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Today at 00:00 local time. */
export function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Same day `months` calendar months later, clamped to the month's last day
 * (Jan 31 + 1 month = Feb 28/29, not Mar 3).
 */
export function addMonths(date: Date, months: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

/**
 * Default range for new date ranges: today → one month later.
 *   const [range, setRange] = useState(defaultDateRange);
 */
export function defaultDateRange(): DateRange {
  const today = startOfToday();
  return { from: today, to: addMonths(today, 1) };
}

/** minDate / maxDate → react-day-picker "disabled" matchers. */
export function limitsToMatchers(minDate?: Date, maxDate?: Date): Matcher[] {
  const matchers: Matcher[] = [];
  if (minDate) matchers.push({ before: minDate });
  if (maxDate) matchers.push({ after: maxDate });
  return matchers;
}

// `!` (important) on selected states so they win over the hover/today styles.
// Selected days use accent-strong (white text 5.48:1) rather than accent (3.77:1):
// day numbers are small text and need 4.5:1.
export const CALENDAR_CLASSES: Partial<ClassNames> = {
  root: 'relative text-body',
  months: 'flex flex-col gap-4',
  month: 'flex flex-col gap-2',
  month_caption: 'flex h-control-sm items-center justify-center px-9',
  caption_label: 'text-control font-semibold text-ink',
  nav: 'absolute inset-x-0 top-0 flex items-center justify-between',
  button_previous: 'btn btn-ghost btn-icon btn-sm',
  button_next: 'btn btn-ghost btn-icon btn-sm',
  chevron: 'size-4 fill-current',
  month_grid: 'border-collapse',
  weekday: 'size-9 text-center text-micro text-ink-muted',
  day: 'p-0 text-center',
  day_button:
    'flex size-9 cursor-pointer items-center justify-center rounded-lg text-small text-ink-body transition-colors duration-100 hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus',
  today: '[&>button]:font-bold [&>button]:text-accent-strong',
  selected: '[&>button]:bg-accent-strong! [&>button]:text-on-accent! [&>button]:hover:bg-accent!',
  outside: '[&>button]:text-ink-muted [&>button]:opacity-60',
  disabled: '[&>button]:cursor-not-allowed [&>button]:opacity-40 [&>button]:hover:bg-transparent',
  hidden: 'invisible',
  footer: 'pt-2 text-center text-caption text-ink-muted',
};

// Range shown in DateRangePicker's two independent calendars (each in single
// mode): custom modifiers mark the start, the end and the days between, so
// both calendars paint the same range. Start/end are solid; the days between
// get a continuous soft band on the cells (no gaps between days).
const RANGE_END =
  'bg-accent-soft [&>button]:bg-accent-strong! [&>button]:text-on-accent! [&>button]:hover:bg-accent!';

export const RANGE_MODIFIER_CLASSES: ModifiersClassNames = {
  rangeStart: `rounded-l-lg ${RANGE_END}`,
  rangeEnd: `rounded-r-lg ${RANGE_END}`,
  inRange: 'bg-accent-soft [&>button]:rounded-none [&>button]:text-accent-strong',
};

/** Matchers for RANGE_MODIFIER_CLASSES, from a (possibly partial) range. */
export function rangeModifiers(range: DateRange | undefined) {
  const from = range?.from;
  const to = range?.to;
  return {
    rangeStart: from,
    rangeEnd: to,
    // `after` / `before` are exclusive: only the days strictly between.
    inRange: from && to ? { after: from, before: to } : undefined,
  };
}

/** The day `days` after (or before, when negative) a "YYYY-MM-DD" day, in the same format. */
export function addDaysIso(iso: string, days: number): string {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
