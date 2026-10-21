import type { Dependency, Task } from '../../../shared/api/types';

/**
 * Whether two copies of a task are the same as far as anything on screen goes. The server's answer
 * to a save differs from what the app already shows only in `updatedAt`; putting it in the store
 * anyway makes the chart rebuild itself (its bars vanish for a moment) to draw the same thing.
 */
export function sameTask(a: Task, b: Task): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.description === b.description &&
    a.startDate.slice(0, 10) === b.startDate.slice(0, 10) &&
    a.endDate.slice(0, 10) === b.endDate.slice(0, 10) &&
    a.progress === b.progress &&
    a.priority === b.priority &&
    a.color === b.color &&
    a.type === b.type &&
    a.parentId === b.parentId &&
    a.order === b.order &&
    a.projectId === b.projectId
  );
}

export const sameTasks = (a: readonly Task[], b: readonly Task[]) =>
  a.length === b.length && a.every((task, index) => sameTask(task, b[index]!));

export const sameLink = (link: Dependency, other: Dependency) =>
  link.id === other.id &&
  link.fromTaskId === other.fromTaskId &&
  link.toTaskId === other.toTaskId &&
  link.type === other.type &&
  link.lagDays === other.lagDays;

export const sameLinks = (a: readonly Dependency[], b: readonly Dependency[]) =>
  a.length === b.length && a.every((link, index) => sameLink(link, b[index]!));

/** The order of the links, as the server lists them: oldest first. */
export const byCreation = (a: Dependency, b: Dependency) =>
  a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

/** The order of a level, as the server keeps it: order, then creation, then id. */
export const byPlace = (a: Task, b: Task) =>
  a.order - b.order || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
