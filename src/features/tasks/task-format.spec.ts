import { describe, expect, it } from 'vitest';
import { formatDuration } from './task-format';

const span = (startDate: string, endDate: string) => formatDuration({ startDate, endDate });

describe('formatDuration', () => {
  it('counts days, end day included, under a month', () => {
    expect(span('2026-11-02', '2026-11-02')).toBe('1d');
    expect(span('2026-11-02', '2026-11-08')).toBe('7d');
    // 30 days, but October has 31: not a month yet.
    expect(span('2026-10-01', '2026-10-30')).toBe('30d');
    expect(span('2026-09-11', '2026-10-09')).toBe('29d');
  });

  it('counts calendar months, not 30-day blocks', () => {
    expect(span('2026-09-11', '2026-11-10')).toBe('2M');
    expect(span('2026-09-11', '2026-11-11')).toBe('2M 1d');
    expect(span('2026-09-11', '2026-10-10')).toBe('1M');
    expect(span('2026-10-01', '2026-10-31')).toBe('1M');
    expect(span('2026-10-01', '2026-11-30')).toBe('2M');
    expect(span('2026-10-01', '2026-12-05')).toBe('2M 5d');
  });

  it('takes each month at its own length', () => {
    // February: 28 days is a whole month, and a leap year's 29 too.
    expect(span('2026-02-01', '2026-02-28')).toBe('1M');
    expect(span('2028-02-01', '2028-02-29')).toBe('1M');
    expect(span('2028-02-01', '2028-02-28')).toBe('28d');
    expect(span('2026-01-15', '2026-02-14')).toBe('1M');
    expect(span('2026-02-15', '2026-03-14')).toBe('1M');
  });

  it('ends a month on the last day of a shorter month', () => {
    // Jan 31 + 1 month is Feb 28 (no Feb 31), so Jan 31 – Feb 27 is the month.
    expect(span('2026-01-31', '2026-02-27')).toBe('1M');
    expect(span('2026-01-31', '2026-02-28')).toBe('1M 1d');
    expect(span('2026-01-30', '2026-02-27')).toBe('1M');
    // The day after the shortened month starts counting from the start day again.
    expect(span('2026-01-31', '2026-03-30')).toBe('2M');
    expect(span('2026-03-31', '2026-04-29')).toBe('1M');
  });

  it('crosses years and daylight-saving changes', () => {
    expect(span('2026-12-15', '2027-02-14')).toBe('2M');
    expect(span('2026-01-01', '2026-12-31')).toBe('12M');
    expect(span('2026-01-01', '2027-01-10')).toBe('12M 10d');
    expect(span('2026-03-01', '2026-04-30')).toBe('2M');
    expect(span('2026-10-20', '2026-11-19')).toBe('1M');
  });

  it('agrees with counting month by month, for every start day of three years and every length up to 400 days', () => {
    const iso = (date: Date) => date.toISOString().slice(0, 10);
    /** The day `months` months after `from`, the month's last day when it has no such day. */
    const monthsLater = (from: Date, months: number) => {
      const day = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
      const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
      day.setUTCDate(Math.min(from.getUTCDate(), last));
      return day;
    };
    const mismatches: string[] = [];
    for (let s = Date.UTC(2026, 0, 1); s < Date.UTC(2029, 0, 1); s += 86_400_000) {
      const start = new Date(s);
      for (let length = 1; length <= 400; length++) {
        const after = new Date(s + length * 86_400_000); // the day after the last one
        let months = 0;
        while (monthsLater(start, months + 1) <= after) months++;
        const days = Math.round((+after - +monthsLater(start, months)) / 86_400_000);
        const expected =
          months === 0 ? `${days}d` : days === 0 ? `${months}M` : `${months}M ${days}d`;
        const actual = span(iso(start), iso(new Date(+after - 86_400_000)));
        if (actual !== expected)
          mismatches.push(`${iso(start)} +${length}: ${actual} ≠ ${expected}`);
      }
    }
    expect(mismatches.slice(0, 5)).toEqual([]);
  }, 30_000);

  it('reads full ISO times by their day only', () => {
    expect(span('2026-09-11T00:00:00.000Z', '2026-11-10T00:00:00.000Z')).toBe('2M');
  });
});
