import type { Task } from '../../../shared/api/types';

export interface TaskNode {
  task: Task;
  /** Outline number: "2" for a top-level task, "2.1" for its first child, and so on. */
  outline: string;
  children: TaskNode[];
}

/**
 * Turns the API's flat list into a tree, keeping the API order among siblings. A task whose
 * parent isn't in the list counts as top-level, so nothing can disappear from the board.
 */
export function buildTaskTree(tasks: readonly Task[]): TaskNode[] {
  const ids = new Set(tasks.map((task) => task.id));
  const childrenOf = new Map<string | null, Task[]>();
  for (const task of tasks) {
    const key = task.parentId && ids.has(task.parentId) ? task.parentId : null;
    const siblings = childrenOf.get(key);
    if (siblings) siblings.push(task);
    else childrenOf.set(key, [task]);
  }

  // `seen` stops a corrupt cycle (A under B under A) from recursing forever.
  const build = (parentId: string | null, prefix: string, seen: Set<string>): TaskNode[] =>
    (childrenOf.get(parentId) ?? [])
      .filter((task) => !seen.has(task.id))
      .map((task, index) => {
        const outline = prefix ? `${prefix}.${index + 1}` : String(index + 1);
        return {
          task,
          outline,
          children: build(task.id, outline, new Set(seen).add(task.id)),
        };
      });

  return build(null, '', new Set());
}
