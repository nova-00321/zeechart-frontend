import type { CreateTaskDto } from '../../../shared/api/types';

// The values the backend accepts for a task's type and priority. The types come from the
// generated contract, so if the backend adds or renames a value these records stop compiling.
export type TaskType = NonNullable<CreateTaskDto['type']>;
export type TaskPriority = NonNullable<CreateTaskDto['priority']>;

export interface Option<T extends string> {
  value: T;
  label: string;
}

const TYPE_LABELS: Record<TaskType, string> = {
  task: 'Task',
  group: 'Group',
  milestone: 'Milestone',
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

const toOptions = <T extends string>(labels: Record<T, string>): Option<T>[] =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));

export const TASK_TYPE_OPTIONS = toOptions(TYPE_LABELS);
export const TASK_PRIORITY_OPTIONS = toOptions(PRIORITY_LABELS);

/** Display name for a value from the API, which types them as plain strings. */
export const typeLabel = (type: string) => TYPE_LABELS[type as TaskType] ?? type;
export const priorityLabel = (priority: string) =>
  PRIORITY_LABELS[priority as TaskPriority] ?? priority;
