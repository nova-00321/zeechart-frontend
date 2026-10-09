import { isFiller, type ChartItem } from './chart-data';

// Reading the chart's own row tree after a row was dragged in its list. The library moves the row
// itself (before, after or inside the row it was dropped on) and only reports the two rows, so the
// new place is read from the tree it keeps. Guarded like the other internals: missing pieces give
// null, and the caller puts the stored order back.

interface TaskNode {
  id: string;
  data: unknown;
  parent?: TaskNode;
  children?: TaskNode[];
}
interface Internals {
  context?: {
    store?: {
      getDataManager?: () => {
        getTaskById?: (id: string) => TaskNode | undefined;
        tasks?: TaskNode[];
      };
    };
  };
}

/** Where a dragged row is now: its group (null: the top level) and its index among real tasks. */
export interface RowPlace {
  parentId: string | null;
  index: number;
  /**
   * It was dropped "inside" a milestone, which never holds tasks, so it goes right after it instead
   * (and the chart is redrawn from the saved order). Into a plain task is fine: it becomes a group.
   */
  reshaped: boolean;
}

interface RowTree {
  rawData?: unknown[];
  collapsedTaskIds?: Set<string>;
  initTasks?: (fresh: boolean) => void;
  invalidateCache?: () => void;
  getTaskById?: (id: string) => TaskNode | undefined;
  event?: { emit?: (name: string) => void };
}

/**
 * Builds the chart's row tree again from `data`, in the chart that is there (no new chart, so
 * nothing blinks). Its in-place update keeps a row where it was among its old siblings and loses a
 * row that changed group; a fresh tree has every row in the given place. Folded groups stay folded.
 * The chart draws on its next frame (its redraws are scheduled, so the options update that may
 * follow in the same tick does not draw twice). False when the internals are not there; the
 * caller then builds a new chart instead.
 */
export function reloadRows(instance: unknown, data: unknown[]): boolean {
  const tree = (instance as Internals | null | undefined)?.context?.store?.getDataManager?.() as
    RowTree | undefined;
  if (!tree || typeof tree.initTasks !== 'function' || !(tree.collapsedTaskIds instanceof Set)) {
    return false;
  }
  const folded = [...tree.collapsedTaskIds];
  tree.rawData = data;
  tree.initTasks(true);
  for (const id of folded) if (tree.getTaskById?.(id)) tree.collapsedTaskIds.add(id);
  tree.invalidateCache?.();
  tree.event?.emit?.('data-update');
  return true;
}

/**
 * Lets the chart take new column widths from its options. On an update it keeps each column's
 * earlier width (it remembers them by column) and ignores the new one; the list must stay the same
 * width when the fold-arrow room comes or goes (see handlerWidth), so the memory is cleared just
 * before the options with the new widths arrive. Missing internals: nothing happens.
 */
export function forgetColumnWidths(instance: unknown): void {
  const columns = (
    instance as {
      context?: { store?: { getColumnManager?: () => { temporaryLeafColumns?: unknown[] } } };
    } | null
  )?.context?.store?.getColumnManager?.();
  if (columns && Array.isArray(columns.temporaryLeafColumns)) columns.temporaryLeafColumns = [];
}

/** Whether the chart shows a group's tasks (it folds them with its arrow). Unknown: shown. */
export function isExpanded(instance: unknown, id: string): boolean {
  const data = (instance as Internals | null | undefined)?.context?.store?.getDataManager?.();
  const node = data?.getTaskById?.(id) as (TaskNode & { expanded?: boolean }) | undefined;
  return node?.expanded !== false;
}

const isMilestone = (node: TaskNode | undefined) =>
  (node?.data as ChartItem | undefined)?.task?.type === 'milestone';

export function placeAfterRowDrag(instance: unknown, id: string): RowPlace | null {
  const data = (instance as Internals | null | undefined)?.context?.store?.getDataManager?.();
  const node = data?.getTaskById?.(id);
  if (!data || !node) return null;
  // The Events row, the filler rows and the end marker are rows too; they don't count.
  const real = (nodes: TaskNode[] | undefined) => (nodes ?? []).filter((n) => !isFiller(n.data));
  const levelOf = (parent: TaskNode | undefined) => real(parent ? parent.children : data.tasks);

  const parent = node.parent;
  if (parent && isMilestone(parent)) {
    const above = parent.parent;
    const level = levelOf(above).filter((n) => n.id !== id);
    return {
      parentId: above?.id ?? null,
      index: level.findIndex((n) => n.id === parent.id) + 1,
      reshaped: true,
    };
  }
  const index = levelOf(parent).findIndex((n) => n.id === id);
  if (index < 0) return null;
  return { parentId: parent?.id ?? null, index, reshaped: false };
}
