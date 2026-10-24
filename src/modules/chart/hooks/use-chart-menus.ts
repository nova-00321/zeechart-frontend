import { useState } from 'react';
import { useAppStore } from '../../../shared/store/app-store';
import { TASK_COLORS } from '../../../shared/theme/task-colors';
import type { ChartMenuState } from '../components/ChartMenu';
import { chartHover } from '../lib/interactions/chart-hover';
import { isEmptyGrid } from '../lib/interactions/chart-scroll';
import { addDaysIso } from '../lib/layout/chart-axis';
import { isFiller, type ChartItem } from '../lib/layout/chart-data';
import { isLocked } from '../lib/layout/chart-dimensions';
import { useOnLock } from './use-on-lock';

const NEW_NAMES = { task: 'New task', milestone: 'New milestone', group: 'New group' } as const;

/** An action on a checked task applies to every checked task, as on the task board. */
const targetsOf = (id: string) => {
  const checked = useAppStore.getState().checkedTaskIds;
  return checked.includes(id) ? checked : [id];
};

/** Unchecks the tasks that are gone (one that could not be deleted stays checked). */
const forgetChecked = (ids: string[]) => {
  const { checkedTaskIds, setCheckedTaskIds } = useAppStore.getState();
  setCheckedTaskIds(checkedTaskIds.filter((id) => !ids.includes(id)));
};

/**
 * The right-click menu. On a bar or a row of the list: Edit, Duplicate, Group, Delete. On empty
 * grid: a new task, milestone or group on the day under the pointer. Locked: every action in it
 * changes the plan, so there is no menu. Also the two dialogs it can open (delete, group).
 */
export function useChartMenus({
  instanceOf,
  tasksProp,
}: {
  instanceOf: () => unknown;
  /** Set when the chart draws given tasks (showcase, tests): nothing is added then. */
  tasksProp: unknown;
}) {
  const [menu, setMenu] = useState<ChartMenuState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [grouping, setGrouping] = useState<string[] | null>(null);
  useOnLock(() => {
    setMenu(null);
    setPendingDelete(null);
    setGrouping(null);
  });

  const openTaskMenu = (event: MouseEvent, item: ChartItem) => {
    if (isFiller(item)) return;
    event.preventDefault();
    if (isLocked()) return;
    chartHover.set(null);
    setMenu({ kind: 'task', x: event.clientX, y: event.clientY, taskId: item.id });
  };
  // The chart reports a right-click on a row of the list without a time, and on a row of the
  // timeline with the time under the pointer.
  const onContextMenuRow = (
    event: MouseEvent,
    row: unknown,
    time?: { format: (pattern: string) => string },
  ) => {
    event.preventDefault();
    if (isLocked()) return;
    if (!time) {
      if (!isFiller(row)) openTaskMenu(event, row as ChartItem);
      return;
    }
    // On a bar the bar's own menu opens (onContextMenuSlider); only empty grid adds.
    const instance = instanceOf();
    if (tasksProp || !instance || !isEmptyGrid(instance, event)) return;
    if (!useAppStore.getState().selectedProjectId) return;
    chartHover.set(null);
    setMenu({
      kind: 'blank',
      x: event.clientX,
      y: event.clientY,
      day: time.format('YYYY-MM-DD'),
    });
  };

  const deleteFromMenu = (id: string) => {
    const ids = targetsOf(id);
    // A group takes a confirmation (its tasks are kept, but the group is gone), and so do several
    // tasks at once (all the checked ones, not only the one right-clicked); one task does not.
    const holdsTasks = useAppStore
      .getState()
      .tasks.some((task) => task.parentId !== null && ids.includes(task.parentId));
    if (holdsTasks || ids.length > 1) {
      setPendingDelete(ids);
      return;
    }
    void useAppStore
      .getState()
      .deleteTasks(ids)
      .then(() => {
        // Only the ones that are gone: one that could not be deleted stays checked.
        const left = new Set(useAppStore.getState().tasks.map((task) => task.id));
        forgetChecked(ids.filter((item) => !left.has(item)));
      });
  };
  // A new task starts on the day that was right-clicked and lasts a week; a milestone is that day.
  // It is simply added (no editor opens); its name and the rest are edited from the list or chart.
  const createAt = async (kind: 'task' | 'milestone' | 'group', day: string) => {
    const projectId = useAppStore.getState().selectedProjectId;
    if (!projectId) return;
    await useAppStore.getState().createTask({
      name: NEW_NAMES[kind],
      type: kind,
      projectId,
      startDate: day,
      endDate: kind === 'milestone' ? day : addDaysIso(day, 6),
      color: TASK_COLORS[0]?.value ?? '#2a78d6',
      priority: 'medium',
    });
  };

  return {
    menu,
    closeMenu: () => setMenu(null),
    openTaskMenu,
    onContextMenuRow,
    deleteFromMenu,
    groupFromMenu: (id: string) => setGrouping(targetsOf(id)),
    createAt,
    pendingDelete,
    closeDelete: () => setPendingDelete(null),
    forgetChecked,
    grouping,
    closeGrouping: () => setGrouping(null),
  };
}
