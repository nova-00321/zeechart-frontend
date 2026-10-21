import { DAY_MS } from '../../../shared/utils/date';
import type { Dependency, DependencyType, Task } from '../../../shared/api/types';

/** The longest lag or lead of a link, in days (the server allows the same). */
export const MAX_LAG_DAYS = 365;

/** The four ways to tie two tasks, with the sentence that explains each. */
export const DEPENDENCY_TYPES: { value: DependencyType; label: string }[] = [
  { value: 'FS', label: 'Finish to start' },
  { value: 'SS', label: 'Start to start' },
  { value: 'FF', label: 'Finish to finish' },
  { value: 'SF', label: 'Start to finish' },
];

const dayOf = (date: string) => Date.parse(date.slice(0, 10)) / DAY_MS;

/**
 * Whether the dates break the link. With a lag of L days the successor must (FS) start L days
 * after the day following the predecessor's last day, (SS) start L days after the predecessor
 * starts, (FF) end L days after the predecessor ends, or (SF) end L days after it starts. A
 * negative lag (a lead) lets them overlap. The server keeps the links true itself; this only
 * colors an arrow red when the stored dates disagree.
 */
export function isLinkBroken(
  link: Pick<Dependency, 'type' | 'lagDays'>,
  from: Task,
  to: Task,
): boolean {
  const lag = link.lagDays;
  switch (link.type) {
    case 'FS':
      return dayOf(to.startDate) < dayOf(from.endDate) + 1 + lag;
    case 'SS':
      return dayOf(to.startDate) < dayOf(from.startDate) + lag;
    case 'FF':
      return dayOf(to.endDate) < dayOf(from.endDate) + lag;
    case 'SF':
      return dayOf(to.endDate) < dayOf(from.startDate) + lag;
  }
}

/** "+2 days", "−1 day": the lag of a link as a short label; empty for none. */
export function lagLabel(lagDays: number): string {
  if (lagDays === 0) return '';
  const days = Math.abs(lagDays);
  return `${lagDays > 0 ? '+' : '−'}${days} ${days === 1 ? 'day' : 'days'}`;
}
