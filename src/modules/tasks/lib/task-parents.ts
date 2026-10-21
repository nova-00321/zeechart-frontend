import type { Task } from '../../../shared/api/types';

/** The task and everything inside it: none of them can be its group. */
export function tasksInside(tasks: Task[], id: string): Set<string> {
  const ids = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const item of tasks) {
      if (item.parentId && ids.has(item.parentId) && !ids.has(item.id)) {
        ids.add(item.id);
        grew = true;
      }
    }
  }
  return ids;
}

/**
 * What a task can go into: a group, or a plain task (which then becomes a group, as when a row is
 * dropped onto it). Not a milestone, which holds no tasks, and not `excluded` (the task itself and
 * what is inside it). Listed in the chart's order, indented by level.
 */
export function parentChoices(tasks: Task[], excluded: Set<string>) {
  const list: { value: string; label: string }[] = [];
  const walk = (parentId: string | null, depth: number) =>
    tasks
      .filter((item) => item.parentId === parentId)
      .sort((a, b) => a.order - b.order)
      .forEach((item) => {
        if (excluded.has(item.id)) return;
        if (item.type !== 'milestone') {
          list.push({ value: item.id, label: `${'   '.repeat(depth)}${item.name}` });
        }
        walk(item.id, depth + 1);
      });
  walk(null, 0);
  return list;
}
