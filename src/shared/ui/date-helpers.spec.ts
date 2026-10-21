import { describe, expect, it } from 'vitest';
import { expiresOn } from '../../modules/members/lib/invite-link';
import { formatDay } from '../../modules/tasks/lib/task-format';
import { formatDate } from './calendar';

// The date helpers print exactly what they printed before their formats moved into one module
// (#75): each is compared with a format made the way it used to make its own. Doesn't import the
// new module, so it runs the same on the code before the change.

const local = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, options);

describe('date helpers print as before (#75)', () => {
  it("a task's day: the medium date style, from its YYYY-MM-DD as a local day", () => {
    for (const iso of ['2026-01-05', '2026-10-07', '2026-12-31T00:00:00.000Z']) {
      const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
      expect(formatDay(iso)).toBe(local({ dateStyle: 'medium' }).format(new Date(y, m - 1, d)));
    }
  });

  it("a date picker's field: year, short month and day", () => {
    const date = new Date(2026, 9, 7);
    expect(formatDate(date)).toBe(
      local({ year: 'numeric', month: 'short', day: 'numeric' }).format(date),
    );
  });

  it("an invite link's expiry: short month and day", () => {
    const iso = '2026-10-26T09:30:00.000Z';
    expect(expiresOn(iso)).toBe(local({ month: 'short', day: 'numeric' }).format(new Date(iso)));
  });
});
