import { describe, expect, it } from 'vitest';
import type { ProjectEvent } from '../../../shared/api/types';
import { dayRange, placedMessage, pushedCount, pushedMessage } from './event-placement';

/** Intl puts thin spaces around the dash of a range: compared as plain spaces. */
const plain = (text: string | null) => text?.replace(/\s/g, ' ') ?? null;

const ev = (id: string, startDate: string, endDate: string) =>
  ({ id, name: id, startDate, endDate }) as ProjectEvent;

describe('dayRange', () => {
  it('names one day, days in one month, across months and across years', () => {
    expect(plain(dayRange('2026-10-21', '2026-10-21'))).toBe('Oct 21');
    expect(plain(dayRange('2026-10-21', '2026-10-24'))).toBe('Oct 21 – 24');
    expect(plain(dayRange('2026-10-30', '2026-11-02'))).toBe('Oct 30 – Nov 2');
    expect(plain(dayRange('2026-12-30', '2027-01-02'))).toBe('Dec 30, 2026 – Jan 2, 2027');
    // A timestamp counts as its day.
    expect(plain(dayRange('2026-10-21T00:00:00.000Z', '2026-10-24T00:00:00.000Z'))).toBe(
      'Oct 21 – 24',
    );
  });
});

describe('placedMessage', () => {
  const launch = ev('Launch', '2026-10-10', '2026-10-20');
  const asked = { startDate: '2026-10-15', endDate: '2026-10-18' };

  it('is null when the event got the asked days', () => {
    expect(placedMessage(asked, ev('n', '2026-10-15', '2026-10-18'), [launch])).toBeNull();
  });

  it('says where it went, after the event that ends the day before', () => {
    const placed = ev('n', '2026-10-21', '2026-10-24');
    expect(plain(placedMessage(asked, placed, [launch, placed]))).toBe(
      'Placed Oct 21 – 24, after “Launch”',
    );
  });

  it('still says where when that event is not in the list', () => {
    expect(plain(placedMessage(asked, ev('n', '2026-10-21', '2026-10-24'), []))).toBe(
      'Placed Oct 21 – 24, after other events',
    );
  });
});

describe('pushedCount', () => {
  const before = [
    ev('e', '2026-10-01', '2026-10-03'),
    ev('d', '2026-10-10', '2026-10-14'),
    ev('f', '2026-10-16', '2026-10-17'),
  ];

  it('counts the other events whose days changed, not the edited one', () => {
    const changes = {
      events: {
        upsert: [
          ev('e', '2026-10-08', '2026-10-12'),
          ev('d', '2026-10-13', '2026-10-17'),
          ev('f', '2026-10-18', '2026-10-19'),
        ],
        delete: [],
      },
    };
    expect(pushedCount(before, changes, 'e')).toBe(2);
  });

  it('counts none without changes, or when the others kept their days', () => {
    expect(pushedCount(before, undefined, 'e')).toBe(0);
    const changes = {
      events: { upsert: [ev('e', '2026-10-04', '2026-10-05'), before[1]!], delete: [] },
    };
    expect(pushedCount(before, changes, 'e')).toBe(0);
  });

  it('says it in words', () => {
    expect(pushedMessage(1)).toBe('1 event moved later');
    expect(pushedMessage(3)).toBe('3 events moved later');
  });
});
