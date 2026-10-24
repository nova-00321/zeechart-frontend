import { versionOf } from '../api/core/row-versions';
import type { RowChange, RowChanges, Written } from '../api/types';

// The rows a write changed (backend #75: a live message's `changes`, or a write's answer), put into
// a list of the store instead of loading the whole project again. Shared by the slices that keep
// those lists (tasks and links, events, projects). Each list keeps its rules:
// - a row older than the one shown is left out: versions only go up, and a message can arrive
//   after the answer to this tab's own later save;
// - a row deleted lately stays deleted: a late message can't bring it back;
// - a row that shows the same as before keeps its object, so nothing is drawn again for it (the
//   chart rebuilds itself for a new task object);
// - the list keeps the server's order.

/** Rows deleted lately (here, or by anyone, as messages said), and when. */
const deletedAt = new Map<string, number>();
/** Long enough for any message about a row to have arrived after its deletion. */
const DELETED_FOR_MS = 60_000;

/** These rows were deleted: a late message about one of them is ignored for a while. */
export function noteDeleted(ids: Iterable<string>) {
  const now = Date.now();
  for (const id of ids) deletedAt.set(id, now);
}

const deletedLately = (id: string) => {
  const at = deletedAt.get(id);
  if (at === undefined) return false;
  if (Date.now() - at <= DELETED_FOR_MS) return true;
  deletedAt.delete(id);
  return false;
};

interface Row {
  id: string;
  version: number;
}

/**
 * `list` with `change` put into it. Returns `list` itself when that changes nothing on screen, so
 * the store needn't be set (and nothing redraws).
 */
export function applyRows<Item extends Row>(
  list: Item[],
  change: RowChange<Item> | undefined,
  rules: { same: (a: Item, b: Item) => boolean; order: (a: Item, b: Item) => number },
): Item[] {
  if (!change || (change.upsert.length === 0 && change.delete.length === 0)) return list;
  const gone = new Set(change.delete);
  const byId = new Map(list.map((item) => [item.id, item]));
  let changed = list.some((item) => gone.has(item.id));
  const next = list.filter((item) => !gone.has(item.id));
  for (const row of change.upsert) {
    if (gone.has(row.id) || deletedLately(row.id)) continue;
    const shown = byId.get(row.id);
    if (!shown) {
      next.push(row);
      changed = true;
      continue;
    }
    // Older than the newest known of it (what is shown may be an older object kept because it
    // looked the same; the API client knows the newest version: rememberChanges). A renumbering
    // keeps the version: the same counts as newer.
    if (row.version < Math.max(shown.version, versionOf(row.id) ?? 0) || rules.same(shown, row)) {
      continue;
    }
    next[next.indexOf(shown)] = row;
    changed = true;
  }
  return changed ? next.sort(rules.order) : list;
}

/** A write's answer split into its row (as the store keeps it) and the rows the write changed. */
export function splitWritten<Item>(answer: Written<Item>): [Item, RowChanges | undefined] {
  const { changes, ...row } = answer;
  return [row as Item, changes];
}
