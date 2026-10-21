import type { StateCreator } from 'zustand';
import type {
  CreateTaskDto,
  Dependency,
  RowChanges,
  Task,
  UpdateTaskDto,
} from '../../shared/api/types';
import type { LoadStatus } from '../projects';
import { createTaskEditSlice } from './slices/task-edit-slice';
import { createTaskGroupSlice } from './slices/task-group-slice';
import { createTaskLoadSlice } from './slices/task-load-slice';
import { createTaskMoveSlice } from './slices/task-move-slice';
import type { TaskPriority, TaskType } from './lib/task-options';

// The tasks of the shown project, as one slice of the app store. Its actions are in slices/, by
// what they do (load, edit, move, group); what they share is in lib/task-sync.ts.
export { deletedHere } from './lib/task-sync';

/** The new dates of a task that was moved or resized on the chart ("YYYY-MM-DD"). */
export interface TaskDates {
  id: string;
  startDate: string;
  endDate: string;
}

export interface TaskSlice {
  /** The tasks of `tasksProjectId`, in the order the API returns them. */
  tasks: Task[];
  /** Which project `tasks` belongs to; null when no project is selected. */
  tasksProjectId: string | null;
  /**
   * The checked tasks, shared by the task board (its checkboxes) and the chart (a clicked bar), so
   * checking a task in one shows it checked in the other. Emptied when another project is opened.
   */
  checkedTaskIds: string[];
  setCheckedTaskIds: (ids: string[]) => void;
  /**
   * Uncheck these tasks (deleted, say), from the selection as it is now: any checked while they
   * were being deleted stay checked.
   */
  uncheckTasks: (ids: string[]) => void;
  /** State of the task list request. Failures are reported with a toast. */
  tasksStatus: LoadStatus;
  taskCreating: boolean;
  fetchTasks: (projectId: string) => Promise<void>;
  /** Forget the tasks, for when no project is selected. */
  clearTasks: () => void;
  /** Resolves true when the task was created. */
  /** Resolves with the new task, or null when it could not be added (a toast says why). */
  createTask: (input: CreateTaskDto) => Promise<Task | null>;
  /**
   * Put a task at `index` among the tasks of `parentId` (null: the top level). Shown at once and
   * saved; on failure it goes back and a toast says why. Resolves true when it was saved.
   */
  moveTaskTo: (id: string, parentId: string | null, index: number) => Promise<boolean>;
  /** Make a task a task, a milestone or a group. Resolves true when saved; a toast says why not. */
  changeTaskType: (id: string, type: TaskType) => Promise<boolean>;
  /** True while a delete, priority or group request for selected tasks is running. */
  tasksBusy: boolean;
  /**
   * Save changes to one task and put the saved task in the list. Resolves true when saved.
   * `failure`, when given, is told why it wasn't: a conflict (the conflict dialog asks what to keep)
   * or another error (a toast said so).
   */
  updateTask: (
    id: string,
    patch: UpdateTaskDto,
    failure?: { conflict?: boolean },
  ) => Promise<boolean>;
  /**
   * Reload the tasks and links without the loading state. The server moves tasks by itself when a
   * dependency needs it (a successor pushed later, a group's tasks moved with it), so the list is
   * read again after those changes. Also after another tab's change (see live-sync).
   *
   * Resolves false when the answer was dropped as out of date: a drag of this tab began while it
   * was loading, or (with `unlessSaving`) a save of this tab was out or began meanwhile. Without
   * `unlessSaving`, a save that began meanwhile makes it load once more after that save (`again`
   * marks that second try). The caller may try again later.
   */
  refreshTasks: (options?: { unlessSaving?: boolean; again?: boolean }) => Promise<boolean>;
  /**
   * Put the tasks and links a write changed into the lists (backend #75: a write's answer, or a
   * live message), instead of loading them all again. Only for the project on screen. Resolves
   * false when there were none to put (the write changed too much to send them): load again then.
   */
  applyTaskChanges: (projectId: string, changes: RowChanges | undefined) => boolean;
  /**
   * Move or resize tasks on the chart. The store changes at once (the bar is already where the
   * user dropped it) and the API is called in the background; if a save fails the task goes back
   * to its old dates and a toast says so. A group moved as a whole takes its tasks with it: the
   * server moves them, so only the group is sent, and the store moves them at once as well.
   */
  moveTasks: (changes: TaskDates[]) => void;
  /** Copy a task (a group is copied with everything inside it); the copy goes last. */
  duplicateTask: (id: string) => Promise<boolean>;
  /** Move a group's tasks up to the group's own level and remove the empty group. */
  releaseGroup: (id: string) => Promise<boolean>;
  /** Delete the tasks; sub-tasks of a deleted group become top-level. Resolves true if all went. */
  deleteTasks: (ids: string[]) => Promise<boolean>;
  setTasksPriority: (ids: string[], priority: TaskPriority) => Promise<boolean>;
  /**
   * Create a group spanning the tasks' dates and move the tasks under it. Resolves true once the
   * group exists (even if moving a task into it failed), so a retry does not make a second one.
   */
  groupTasks: (ids: string[], name: string) => Promise<boolean>;
}

/**
 * The links of the shown project: loaded here, together with the tasks (the server moves tasks when
 * a link needs it, so the two must always match), and kept by dependencies, which changes
 * them. Described here so this feature imports none.
 */
export interface LinksState {
  dependencies: Dependency[];
}

export const createTaskSlice: StateCreator<TaskSlice & LinksState, [], [], TaskSlice> = (...a) => ({
  ...createTaskLoadSlice(...a),
  ...createTaskEditSlice(...a),
  ...createTaskMoveSlice(...a),
  ...createTaskGroupSlice(...a),
});
