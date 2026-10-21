import { loadOrder } from '../../../shared/store/load-order';
import { toast } from '../../../shared/store/toast-store';

// What the task slices (slices/) share while the app runs: which loads and drags are newest, and
// what this tab deleted.

// The loads of the task list (fetchTasks and refreshTasks alike): a late, older answer is dropped.
export const taskLoads = loadOrder();

// Counts the drags. A reload that began before the latest drag must not put its answer over the
// dates that drag has already drawn.
let moves = 0;
export const movesStarted = () => moves;
export const noteMove = () => {
  moves++;
};

/**
 * Another add, or a change of several tasks, is still being saved: this one waits for nothing and
 * is not done, so say so (two at once could each undo the other's change).
 */
export const refusedWhileBusy = <T>(result: T): T => {
  toast.info('Wait for the last change to finish', {
    description: 'Another change of the tasks is still being saved. Try again in a moment.',
  });
  return result;
};

/** Tasks this tab deleted: their Edit dialog closes without "This task was deleted". */
export const deletedHere = new Set<string>();
