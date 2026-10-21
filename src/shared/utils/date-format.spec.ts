import { describe, expect, it } from 'vitest';
import {
  dayFormat,
  dayTimeFormat,
  fullDayTimeFormat,
  pickedDayFormat,
  shortDayFormat,
  utcMonthFormat,
  utcShortDayFormat,
} from './date-format';

// Every date format the app shows, pinned by what it is set to (resolvedOptions, so the test is
// the same in any language the machine runs in): a change to one shows here first (#75).

/** The options a format was made with (the ones the app sets; the locale's own are left out). */
const optionsOf = (format: Intl.DateTimeFormat): Record<string, string> => {
  const { dateStyle, timeStyle, year, month, day, hour, minute } = format.resolvedOptions();
  return Object.fromEntries(
    Object.entries({ dateStyle, timeStyle, year, month, day, hour, minute }).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
};
const utc = (format: Intl.DateTimeFormat) => format.resolvedOptions().timeZone === 'UTC';

describe('date formats (#75)', () => {
  it('a day in full: the medium date style', () => {
    expect(optionsOf(dayFormat)).toEqual({ dateStyle: 'medium' });
  });

  it('a date picker field: year, short month, day', () => {
    expect(optionsOf(pickedDayFormat)).toEqual({ year: 'numeric', month: 'short', day: 'numeric' });
  });

  it('a day without its year: short month and day', () => {
    expect(optionsOf(shortDayFormat)).toEqual({ month: 'short', day: 'numeric' });
  });

  it('when something happened: day and time, and in full for the tooltip', () => {
    expect(optionsOf(dayTimeFormat)).toEqual({
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    expect(optionsOf(fullDayTimeFormat)).toEqual({ dateStyle: 'medium', timeStyle: 'short' });
  });

  it("a plan's days in a version preview: in UTC, so a day never moves", () => {
    expect(optionsOf(utcMonthFormat)).toEqual({ month: 'short' });
    expect(optionsOf(utcShortDayFormat)).toEqual({ month: 'short', day: 'numeric' });
    expect([utc(utcMonthFormat), utc(utcShortDayFormat)]).toEqual([true, true]);
  });

  it("the others are in the reader's own time zone", () => {
    expect(
      [dayFormat, pickedDayFormat, shortDayFormat, dayTimeFormat, fullDayTimeFormat].map(utc),
    ).toEqual([false, false, false, false, false].map(() => utc(new Intl.DateTimeFormat())));
  });
});
