import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetVersions, rememberChanges, versionOf } from '../api/core/row-versions';
import { applyRows, noteDeleted, splitWritten } from './row-changes';

// Rows a write changed (backend #75), put into a list of the store: newer rows replace older ones,
// deleted ones go and stay gone, the same row keeps its object, and the list keeps its order.

interface Item {
  id: string;
  version: number;
  name: string;
  order: number;
}
const item = (id: string, version: number, name = id, order = 1): Item => ({
  id,
  version,
  name,
  order,
});
const rules = {
  same: (a: Item, b: Item) => a.name === b.name && a.order === b.order,
  order: (a: Item, b: Item) => a.order - b.order || a.id.localeCompare(b.id),
};
const names = (list: Item[]) => list.map((row) => `${row.id}:${row.name}@${row.version}`);

beforeEach(() => {
  forgetVersions();
  vi.useRealTimers();
});

describe('applyRows', () => {
  it('puts in new and changed rows and takes out deleted ones, in the list order', () => {
    const list = [item('a', 1, 'A', 1), item('b', 1, 'B', 2), item('c', 1, 'C', 3)];
    const next = applyRows(
      list,
      { upsert: [item('b', 2, 'B2', 2), item('d', 1, 'D', 0)], delete: ['c'] },
      rules,
    );
    expect(names(next)).toEqual(['d:D@1', 'a:A@1', 'b:B2@2']);
  });

  it('nothing to change: the same list (nothing redraws), and an unchanged row keeps its object', () => {
    const list = [item('a', 1, 'A')];
    expect(applyRows(list, undefined, rules)).toBe(list);
    expect(applyRows(list, { upsert: [], delete: [] }, rules)).toBe(list);
    // Newer, but nothing on screen differs (an answer differs only in when it was saved).
    expect(applyRows(list, { upsert: [item('a', 2, 'A')], delete: [] }, rules)).toBe(list);
  });

  it('a row older than the one shown is left out', () => {
    const list = [item('a', 5, 'Newest')];
    expect(applyRows(list, { upsert: [item('a', 4, 'Late')], delete: [] }, rules)).toBe(list);
  });

  it('older than the newest known, though the shown object is older still: left out', () => {
    // v3 is shown; v5 came and looked the same (its object wasn't swapped in), so the version
    // known is 5: a late v4 must not put older content on screen.
    const list = [item('a', 3, 'Same')];
    rememberChanges({ tasks: { upsert: [item('a', 5, 'Same')], delete: [] } });
    expect(applyRows(list, { upsert: [item('a', 4, 'Late')], delete: [] }, rules)).toBe(list);
  });

  it('the same version with another order is taken (numbering again keeps the version)', () => {
    const list = [item('a', 2, 'A', 1), item('b', 2, 'B', 2)];
    const next = applyRows(
      list,
      { upsert: [item('a', 2, 'A', 2), item('b', 2, 'B', 1)], delete: [] },
      rules,
    );
    expect(names(next)).toEqual(['b:B@2', 'a:A@2']);
  });

  it('a row deleted lately is not brought back by a late message, until long after', () => {
    vi.useFakeTimers();
    noteDeleted(['gone']);
    const list = [item('a', 1)];
    expect(applyRows(list, { upsert: [item('gone', 3)], delete: [] }, rules)).toBe(list);
    vi.advanceTimersByTime(61_000);
    expect(names(applyRows(list, { upsert: [item('gone', 3)], delete: [] }, rules))).toEqual([
      'a:a@1',
      'gone:gone@3',
    ]);
  });
});

describe('splitWritten', () => {
  it('takes `changes` off the row the store keeps', () => {
    const changes = { tasks: { upsert: [], delete: ['x'] } };
    const [row, got] = splitWritten({ ...item('a', 1), changes } as never);
    expect(row).toEqual(item('a', 1));
    expect('changes' in (row as object)).toBe(false);
    expect(got).toBe(changes);
  });
});

describe('rememberChanges', () => {
  it('only ever raises a version (a late message cannot lower it)', () => {
    rememberChanges({
      tasks: { upsert: [item('a', 5)], delete: [] },
      project: { id: 'p', version: 2 },
    });
    rememberChanges({
      tasks: { upsert: [item('a', 3)], delete: [] },
      project: { id: 'p', version: 1 },
    });
    expect(versionOf('a')).toBe(5);
    expect(versionOf('p')).toBe(2);
  });
});
