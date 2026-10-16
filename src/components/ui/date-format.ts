// Every date format the app shows, in one place (#75), so the same kind of date reads the same on
// every screen and a new one picks from these instead of making its own. All are in the reader's
// own language and order (`undefined`: the browser's locale); the examples are in English.
//
// A day stored as "YYYY-MM-DD" is turned into a local date first (tasks/task-format.ts parseDay),
// or shown in UTC (the UTC ones below), so it never moves by a day in another time zone.

/** "Oct 7, 2026": a day in full (a task's dates, when a project was made). */
export const dayFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

/** "Oct 7, 2026": the day in a date picker's field. */
export const pickedDayFormat = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

/** "Oct 7": a day near enough that the year goes without saying (invited on, a link's expiry). */
export const shortDayFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
});

/** "Oct 7, 10:30 AM": when something happened lately (the history, the versions list). */
export const dayTimeFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** "Oct 7, 2026, 10:30 AM": the same, in full (its tooltip). */
export const fullDayTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** "Oct": a month of a plan's timeline, from a UTC day (a version's preview). */
export const utcMonthFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  timeZone: 'UTC',
});

/** "Oct 7": a day of a plan's timeline, from a UTC day (a version's preview). */
export const utcShortDayFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
