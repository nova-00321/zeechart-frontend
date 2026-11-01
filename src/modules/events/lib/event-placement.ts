// What the server did with an event's dates, said in words (#106). No two events share a day
// (backend #84): a new event on taken days is placed after the event there, and a moved or
// resized one pushes the events it now overlaps later. Without a message, an event that lands
// on other dates than chosen looks like a bug.

import type { ProjectEvent, RowChanges } from '../../../shared/api/types';
import { addDaysIso, parseDay } from '../../../shared/utils/date';
import { pickedDayFormat, shortDayFormat } from '../../../shared/utils/date-format';

const day = (date: string) => date.slice(0, 10);

/**
 * The days, short, in the reader's own order: "Oct 21", "Oct 21 – 24", "Oct 30 – Nov 2", and with
 * the years when they differ, "Dec 30, 2026 – Jan 2, 2027".
 */
export function dayRange(startDate: string, endDate: string): string {
  const [start, end] = [parseDay(startDate), parseDay(endDate)];
  const format = start.getFullYear() === end.getFullYear() ? shortDayFormat : pickedDayFormat;
  return format.formatRange(start, end);
}

/**
 * The message for a new event the server placed on other days than asked: "Placed Oct 21 – 24,
 * after “Launch”" (the event that ends the day before). Null when it kept the asked days.
 */
export function placedMessage(
  asked: { startDate: string; endDate: string },
  saved: ProjectEvent,
  events: readonly ProjectEvent[],
): string | null {
  if (day(asked.startDate) === day(saved.startDate)) return null;
  const range = dayRange(saved.startDate, saved.endDate);
  const dayBefore = addDaysIso(day(saved.startDate), -1);
  const before = events.find((event) => event.id !== saved.id && day(event.endDate) === dayBefore);
  return before ? `Placed ${range}, after “${before.name}”` : `Placed ${range}, after other events`;
}

/**
 * How many other events a move or resize of `editedId` pushed: those in the write's changes whose
 * days are not the ones `before` showed.
 */
export function pushedCount(
  before: readonly ProjectEvent[],
  changes: RowChanges | undefined,
  editedId: string,
): number {
  const shown = new Map(before.map((event) => [event.id, event]));
  return (changes?.events?.upsert ?? []).filter((event) => {
    const was = shown.get(event.id);
    return (
      event.id !== editedId &&
      was !== undefined &&
      (day(was.startDate) !== day(event.startDate) || day(was.endDate) !== day(event.endDate))
    );
  }).length;
}

/** "1 event moved later", "2 events moved later". */
export const pushedMessage = (count: number) =>
  `${count} ${count === 1 ? 'event' : 'events'} moved later`;
