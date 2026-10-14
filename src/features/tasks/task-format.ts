import type { Task } from '../../api/types';

const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

/** "2026-10-07" (or a longer ISO string) as a local date, so it can never shift by a day. */
export const parseDay = (iso: string) => {
  const [year = 0, month = 1, day = 1] = iso.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const formatDay = (iso: string) => dayFormat.format(parseDay(iso));

/** Whole days from start to end, both included (a one-day task is 1). */
export const durationDays = (task: Pick<Task, 'startDate' | 'endDate'>) =>
  Math.round((parseDay(task.endDate).getTime() - parseDay(task.startDate).getTime()) / 86_400_000) +
  1;

const DAY_MS = 86_400_000;
const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/**
 * `months` calendar months after a day (month 0-based), as a UTC time: the same day of the month,
 * or that month's last day when it is shorter (Jan 31 + 1 month = Feb 28).
 */
const addMonths = (year: number, month: number, day: number, months: number) => {
  const target = new Date(Date.UTC(year, month + months, 1));
  const y = target.getUTCFullYear();
  const m = target.getUTCMonth();
  return Date.UTC(y, m, Math.min(day, daysInMonth(y, m)));
};

/**
 * How long a task runs, end day included, in calendar months and days: "7d" under a month, else
 * "2M" or "1M 5d". A month runs from a day to the day before the same day next month, so
 * Sep 11 – Nov 10 is 2M and Feb 1 – Feb 28 is 1M.
 */
export const formatDuration = (task: Pick<Task, 'startDate' | 'endDate'>) => {
  const [y = 0, m = 1, d = 1] = task.startDate.slice(0, 10).split('-').map(Number);
  const [ey = 0, em = 1, ed = 1] = task.endDate.slice(0, 10).split('-').map(Number);
  const start = Date.UTC(y, m - 1, d);
  const end = Date.UTC(ey, em - 1, ed + 1); // the day after the last one
  const after = new Date(end);
  // At most this many: one more would land in the month after `end`.
  let months = Math.max(0, (after.getUTCFullYear() - y) * 12 + after.getUTCMonth() - (m - 1));
  while (months > 0 && addMonths(y, m - 1, d, months) > end) months--;
  const days = Math.round((end - (months > 0 ? addMonths(y, m - 1, d, months) : start)) / DAY_MS);
  if (months === 0) return `${days}d`;
  return days === 0 ? `${months}M` : `${months}M ${days}d`;
};
