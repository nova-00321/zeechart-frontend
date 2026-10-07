import type { StateCreator } from 'zustand';
import { ApiError } from '../api/errors';
import * as tasksApi from '../api/tasks';
import type { TaskPriority, TaskType } from '../api/task-options';
import type { CreateTaskDto, Task, UpdateTaskDto } from '../api/types';
import type { LoadStatus } from './project-slice';
import { toast } from './toast-store';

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
  /** State of the task list request. Failures are reported with a toast. */
  tasksStatus: LoadStatus;
  taskCreating: boolean;
  fetchTasks: (projectId: string) => Promise<void>;
  /** Forget the tasks, for when no project is selected. */
  clearTasks: () => void;
  /** Resolves true when the task was created. */
  createTask: (input: CreateTaskDto) => Promise<boolean>;
  /** True while a delete, priority or group request for selected tasks is running. */
  tasksBusy: boolean;
  /** Save changes to one task and put the saved task in the list. Resolves true when saved. */
  updateTask: (id: string, patch: UpdateTaskDto) => Promise<boolean>;
  /**
   * Move or resize tasks on the chart. The store changes at once (the bar is already where the
   * user dropped it) and the API is called in the background; if a save fails the task goes back
   * to its old dates and a toast says so.
   */
  moveTasks: (changes: TaskDates[]) => void;
  /** Copy a task (a group is copied with everything inside it); the copy goes last. */
  duplicateTask: (id: string) => Promise<boolean>;
  /** Move a group's tasks up to the group's own level and remove the empty group. */
  releaseGroup: (id: string) => Promise<boolean>;
  /** Delete the tasks; sub-tasks of a deleted group become top-level. Resolves true if all went. */
  deleteTasks: (ids: string[]) => Promise<boolean>;
  setTasksPriority: (ids: string[], priority: TaskPriority) => Promise<boolean>;
  /** Create a group spanning the tasks' dates and move the tasks under it. */
  groupTasks: (ids: string[], name: string) => Promise<boolean>;
}

/** User-facing text for an error. Anything that isn't an ApiError is a bug: log it, show the fallback. */
function messageOf(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  console.error(error);
  return fallback;
}

// Counts the saves sent per task. Several drags of one task can be in flight at once; only the
// newest one may overwrite the store with its answer or put the old dates back.
const saveCounter = new Map<string, number>();

export const createTaskSlice: StateCreator<TaskSlice> = (set, get) => ({
  tasks: [],
  tasksProjectId: null,
  tasksStatus: 'idle',
  taskCreating: false,
  tasksBusy: false,
  checkedTaskIds: [],
  setCheckedTaskIds: (ids) => set({ checkedTaskIds: ids }),

  fetchTasks: async (projectId) => {
    // React StrictMode runs effects twice in development; don't send two requests.
    if (get().tasksStatus === 'loading' && get().tasksProjectId === projectId) return;
    // Switching project: drop the old project's tasks at once instead of showing them under the new one.
    set((state) => ({
      tasksProjectId: projectId,
      tasksStatus: 'loading',
      tasks: state.tasksProjectId === projectId ? state.tasks : [],
      checkedTaskIds: state.tasksProjectId === projectId ? state.checkedTaskIds : [],
    }));
    try {
      const tasks = await tasksApi.listTasks(projectId);
      // The user may have picked another project while this was loading: ignore the late answer.
      if (get().tasksProjectId !== projectId) return;
      set({ tasks, tasksStatus: 'ready' });
    } catch (error) {
      if (get().tasksProjectId !== projectId) return;
      set({ tasksStatus: 'error' });
      toast.error("Couldn't load the tasks", {
        description: messageOf(error, 'Something went wrong. Try again.'),
        action: { label: 'Retry', onClick: () => void get().fetchTasks(projectId) },
      });
    }
  },

  clearTasks: () =>
    set({ tasks: [], tasksProjectId: null, tasksStatus: 'idle', checkedTaskIds: [] }),

  createTask: async (input) => {
    if (get().taskCreating) return false;
    set({ taskCreating: true });
    try {
      const task = await tasksApi.createTask(input);
      set((state) => ({
        // The new task goes last (the server gives it the next order), but only if that
        // project's list is the one on screen.
        tasks: state.tasksProjectId === task.projectId ? [...state.tasks, task] : state.tasks,
        taskCreating: false,
      }));
      toast.success('Task added', { description: `“${task.name}” was added.` });
      return true;
    } catch (error) {
      set({ taskCreating: false });
      toast.error("Couldn't add the task", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },

  updateTask: async (id, patch) => {
    try {
      const saved = await tasksApi.updateTask(id, patch);
      set((state) => ({ tasks: state.tasks.map((task) => (task.id === saved.id ? saved : task)) }));
      return true;
    } catch (error) {
      toast.error("Couldn't save the task", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },

  moveTasks: (changes) => {
    const byId = new Map(get().tasks.map((task) => [task.id, task]));
    // Skip what did not change (a click on a bar, a drag that ended where it began).
    const moves = changes.filter((change) => {
      const task = byId.get(change.id);
      return (
        task &&
        (task.startDate.slice(0, 10) !== change.startDate ||
          task.endDate.slice(0, 10) !== change.endDate)
      );
    });
    if (moves.length === 0) return;

    const before = new Map(moves.map((move) => [move.id, byId.get(move.id)!]));
    const ticket = new Map<string, number>();
    for (const move of moves) {
      const next = (saveCounter.get(move.id) ?? 0) + 1;
      saveCounter.set(move.id, next);
      ticket.set(move.id, next);
    }
    const newest = (id: string) => saveCounter.get(id) === ticket.get(id);

    // Optimistic: the store has the new dates before any request leaves.
    const moved = new Map(moves.map((move) => [move.id, move]));
    set((state) => ({
      tasks: state.tasks.map((task) => {
        const move = moved.get(task.id);
        return move ? { ...task, startDate: move.startDate, endDate: move.endDate } : task;
      }),
    }));

    for (const move of moves) {
      void tasksApi
        .updateTask(move.id, { startDate: move.startDate, endDate: move.endDate })
        .then((saved) => {
          if (!newest(move.id)) return;
          set((state) => ({
            tasks: state.tasks.map((task) => (task.id === saved.id ? saved : task)),
          }));
        })
        .catch((error: unknown) => {
          if (!newest(move.id)) return;
          const old = before.get(move.id);
          if (old) {
            set((state) => ({
              tasks: state.tasks.map((task) => (task.id === old.id ? old : task)),
            }));
          }
          toast.error("Couldn't save the new dates", {
            description: messageOf(error, 'The task went back to its old dates.'),
          });
        });
    }
  },

  duplicateTask: async (id) => {
    const { tasks, tasksProjectId, tasksBusy } = get();
    const root = tasks.find((task) => task.id === id);
    if (tasksBusy || !root || !tasksProjectId) return false;
    set({ tasksBusy: true });
    // Parents are created before their children, so the copies can point at the new parent ids.
    const copyTree = async (source: Task, parentId: string | null, name: string) => {
      const copy = await tasksApi.createTask({
        name,
        description: source.description ?? undefined,
        type: source.type as TaskType,
        startDate: source.startDate.slice(0, 10),
        endDate: source.endDate.slice(0, 10),
        progress: source.progress,
        priority: source.priority as TaskPriority,
        color: source.color,
        projectId: tasksProjectId,
        parentId,
      });
      if (get().tasksProjectId === tasksProjectId) {
        set((state) => ({ tasks: [...state.tasks, copy] }));
      }
      for (const child of tasks.filter((task) => task.parentId === source.id)) {
        await copyTree(child, copy.id, child.name);
      }
    };
    try {
      await copyTree(root, root.parentId, `${root.name} (copy)`.slice(0, 255));
      set({ tasksBusy: false });
      toast.success('Task duplicated');
      return true;
    } catch (error) {
      set({ tasksBusy: false });
      toast.error("Couldn't duplicate the task", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },

  releaseGroup: async (id) => {
    const { tasks, tasksProjectId, tasksBusy } = get();
    const group = tasks.find((task) => task.id === id);
    if (tasksBusy || !group || group.type !== 'group' || !tasksProjectId) return false;
    set({ tasksBusy: true });
    try {
      for (const child of tasks.filter((task) => task.parentId === id)) {
        await tasksApi.setTaskParent(child.id, group.parentId);
      }
      await tasksApi.deleteTask(id);
      const fresh = await tasksApi.listTasks(tasksProjectId);
      if (get().tasksProjectId === tasksProjectId) set({ tasks: fresh });
      set({ tasksBusy: false });
      toast.success('Group released', {
        description: `“${group.name}” was removed; its tasks are kept.`,
      });
      return true;
    } catch (error) {
      set({ tasksBusy: false });
      toast.error("Couldn't release the group", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },

  deleteTasks: async (ids) => {
    if (get().tasksBusy || ids.length === 0) return false;
    set({ tasksBusy: true });
    const results = await Promise.allSettled(ids.map((id) => tasksApi.deleteTask(id)));
    // A task that is already gone (404) counts as deleted: the list should not show it anymore.
    const gone = new Set(
      ids.filter((_, i) => {
        const result = results[i];
        return (
          result?.status === 'fulfilled' ||
          (result?.status === 'rejected' &&
            result.reason instanceof ApiError &&
            result.reason.status === 404)
        );
      }),
    );
    set((state) => ({
      tasks: state.tasks
        .filter((task) => !gone.has(task.id))
        // The backend keeps a deleted group's sub-tasks and makes them top-level.
        .map((task) =>
          task.parentId && gone.has(task.parentId) ? { ...task, parentId: null } : task,
        ),
      tasksBusy: false,
    }));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) {
      toast.error(`Couldn't delete ${ids.length - gone.size} of ${ids.length} tasks`, {
        description: messageOf(failed.reason, 'Something went wrong. Try again.'),
      });
      return false;
    }
    toast.success(ids.length === 1 ? 'Task deleted' : `${ids.length} tasks deleted`);
    return true;
  },

  setTasksPriority: async (ids, priority) => {
    if (get().tasksBusy || ids.length === 0) return false;
    set({ tasksBusy: true });
    const results = await Promise.allSettled(
      ids.map((id) => tasksApi.updateTask(id, { priority })),
    );
    const updated = new Map<string, Task>();
    for (const result of results) {
      if (result.status === 'fulfilled') updated.set(result.value.id, result.value);
    }
    set((state) => ({
      tasks: state.tasks.map((task) => updated.get(task.id) ?? task),
      tasksBusy: false,
    }));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) {
      toast.error("Couldn't change the priority of every task", {
        description: messageOf(failed.reason, 'Something went wrong. Try again.'),
      });
      return false;
    }
    toast.success(
      ids.length === 1 ? 'Priority changed' : `Priority changed for ${ids.length} tasks`,
    );
    return true;
  },

  groupTasks: async (ids, name) => {
    const { tasks, tasksProjectId, tasksBusy } = get();
    // A selected task whose ancestor is selected too moves with that ancestor, so its subtree
    // stays intact instead of being flattened into the new group.
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const picked = new Set(ids);
    const hasPickedAncestor = (task: Task) => {
      for (let p = task.parentId; p; p = byId.get(p)?.parentId ?? null) {
        if (picked.has(p)) return true;
      }
      return false;
    };
    const members = tasks.filter((task) => picked.has(task.id) && !hasPickedAncestor(task));
    const first = members[0];
    if (tasksBusy || !first || !tasksProjectId) return false;
    set({ tasksBusy: true });
    const days = (task: Task) => [task.startDate.slice(0, 10), task.endDate.slice(0, 10)] as const;
    try {
      // The group covers every member's dates (ISO dates sort as text).
      const group = await tasksApi.createTask({
        name,
        type: 'group',
        projectId: tasksProjectId,
        color: first.color,
        // Where its first member was, so the group does not jump to the end of the list.
        order: Math.min(...members.map((task) => task.order)),
        startDate: members.map((task) => days(task)[0]).sort()[0] ?? days(first)[0],
        endDate:
          members
            .map((task) => days(task)[1])
            .sort()
            .reverse()[0] ?? days(first)[1],
      });
      const results = await Promise.allSettled(
        members.map((task) => tasksApi.setTaskParent(task.id, group.id)),
      );
      // Several tasks changed at once; reload the list rather than patching it by hand.
      const fresh = await tasksApi.listTasks(tasksProjectId);
      if (get().tasksProjectId === tasksProjectId) set({ tasks: fresh });
      set({ tasksBusy: false });
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) {
        toast.error("Couldn't move every task into the group", {
          description: messageOf(failed.reason, 'Something went wrong. Try again.'),
        });
        return false;
      }
      toast.success('Group created', {
        description: `“${name}” now holds ${members.length} ${members.length === 1 ? 'item' : 'items'}.`,
      });
      return true;
    } catch (error) {
      set({ tasksBusy: false });
      toast.error("Couldn't create the group", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },
});
