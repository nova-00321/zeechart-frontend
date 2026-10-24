import { TASK_COLORS } from '../../../shared/theme/task-colors';

/** The same color for the same person, every time, from the task palette (chips and cursors). */
export const colorOf = (userId: string) => {
  let hash = 0;
  for (const char of userId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TASK_COLORS[hash % TASK_COLORS.length]?.value ?? '#2a78d6';
};
