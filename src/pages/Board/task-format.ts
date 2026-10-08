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
