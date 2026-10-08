import type { StateCreator } from 'zustand';
import { ApiError } from '../api/errors';
import * as dependenciesApi from '../api/dependencies';
import * as tasksApi from '../api/tasks';
import type { TaskPriority, TaskType } from '../api/task-options';
import type {
  CreateTaskDto,
  Dependency,
  DependencyType,
  Task,
  UpdateDependencyDto,
  UpdateTaskDto,
} from '../api/types';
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
  /** The links between the tasks of `tasksProjectId`: the arrows of the chart. */
  dependencies: Dependency[];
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
   * Reload the tasks and links without the loading state. The server moves tasks by itself when a
   * dependency needs it (a successor pushed later, a group's tasks moved with it), so the list is
   * read again after those changes.
   */
  refreshTasks: () => Promise<void>;
  /**
   * Move or resize tasks on the chart. The store changes at once (the bar is already where the
   * user dropped it) and the API is called in the background; if a save fails the task goes back
   * to its old dates and a toast says so. A group moved as a whole takes its tasks with it: the
   * server moves them, so only the group is sent, and the store moves them at once as well.
   */
  moveTasks: (changes: TaskDates[]) => void;
  /**
   * Make `toId` come after `fromId`. The link actions resolve null when it worked, or the
   * reason it was refused (a cycle, a duplicate, an impossible schedule...) for the caller to show
   * next to the link; they do not raise a toast themselves.
   */
  createDependency: (
    fromId: string,
    toId: string,
    type?: DependencyType,
    lagDays?: number,
  ) => Promise<string | null>;
  /** Change the type and/or the lag (negative: a lead); the server moves the successor if needed. */
  updateDependency: (id: string, patch: UpdateDependencyDto) => Promise<string | null>;
  removeDependency: (id: string) => Promise<string | null>;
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
  dependencies: [],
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
      dependencies: state.tasksProjectId === projectId ? state.dependencies : [],
      checkedTaskIds: state.tasksProjectId === projectId ? state.checkedTaskIds : [],
    }));
    try {
      // The links are a bonus: if only they fail to load, the tasks still show.
      const [tasks, dependencies] = await Promise.all([
        tasksApi.listTasks(projectId),
        dependenciesApi.listDependencies(projectId).catch((error: unknown) => {
          console.error(error);
          return [] as Dependency[];
        }),
      ]);
      // The user may have picked another project while this was loading: ignore the late answer.
      if (get().tasksProjectId !== projectId) return;
      set({ tasks, dependencies, tasksStatus: 'ready' });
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
    set({
      tasks: [],
      dependencies: [],
      tasksProjectId: null,
      tasksStatus: 'idle',
      checkedTaskIds: [],
    }),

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
      // New dates can move other tasks (a group's tasks, the successors of a linked task).
      if (
        (patch.startDate || patch.endDate) &&
        (saved.type === 'group' || get().dependencies.length > 0)
      ) {
        void get().refreshTasks();
      }
      return true;
    } catch (error) {
      toast.error("Couldn't save the task", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },

  refreshTasks: async () => {
    const projectId = get().tasksProjectId;
    if (!projectId) return;
    try {
      const [tasks, dependencies] = await Promise.all([
        tasksApi.listTasks(projectId),
        dependenciesApi.listDependencies(projectId),
      ]);
      if (get().tasksProjectId !== projectId) return;
      set({ tasks, dependencies });
    } catch (error) {
      console.error(error);
    }
  },

  createDependency: async (fromId, toId, type = 'FS', lagDays = 0) => {
    try {
      const link = await dependenciesApi.createDependency({
        fromTaskId: fromId,
        toTaskId: toId,
        type,
        lagDays,
      });
      set((state) =>
        state.tasksProjectId === link.projectId
          ? { dependencies: [...state.dependencies, link] }
          : state,
      );
      // A successor that was too early has been moved by the server.
      void get().refreshTasks();
      return null;
    } catch (error) {
      return messageOf(error, "Couldn't link the tasks. Try again.");
    }
  },

  updateDependency: async (id, patch) => {
    try {
      const saved = await dependenciesApi.updateDependency(id, patch);
      set((state) => ({
        dependencies: state.dependencies.map((link) => (link.id === saved.id ? saved : link)),
      }));
      void get().refreshTasks();
      return null;
    } catch (error) {
      return messageOf(error, "Couldn't change the link. Try again.");
    }
  },

  removeDependency: async (id) => {
    try {
      await dependenciesApi.deleteDependency(id);
      set((state) => ({ dependencies: state.dependencies.filter((link) => link.id !== id) }));
      return null;
    } catch (error) {
      return messageOf(error, "Couldn't remove the link. Try again.");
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

    // A group moved by the same number of days at both ends takes its tasks along. The server
    // does that, so the chart's separate entries for those tasks are dropped (applying both would
    // move them twice); the store moves them now so that nothing waits for the answer.
    const dayOf = (date: string) => Date.parse(date.slice(0, 10)) / 86_400_000;
    const shifts = new Map<string, number>();
    for (const move of moves) {
      const task = byId.get(move.id)!;
      const sameLength =
        dayOf(move.endDate) - dayOf(move.startDate) === dayOf(task.endDate) - dayOf(task.startDate);
      const days = dayOf(move.startDate) - dayOf(task.startDate);
      if (task.type === 'group' && sameLength && days !== 0) shifts.set(task.id, days);
    }
    const shiftedAbove = (id: string) => {
      for (let parent = byId.get(id)?.parentId; parent; parent = byId.get(parent)?.parentId) {
        if (shifts.has(parent)) return true;
      }
      return false;
    };
    const sent = moves.filter((move) => !shiftedAbove(move.id));
    // Group id -> the tasks below it that move with it, with their new dates.
    const along = new Map<string, TaskDates[]>();
    const addDays = (date: string, days: number) =>
      new Date((dayOf(date) + days) * 86_400_000).toISOString().slice(0, 10);
    for (const [groupId, days] of shifts) {
      if (!sent.some((move) => move.id === groupId)) continue;
      const below: TaskDates[] = [];
      const queue = [groupId];
      while (queue.length > 0) {
        const parent = queue.pop()!;
        for (const task of get().tasks.filter((candidate) => candidate.parentId === parent)) {
          below.push({
            id: task.id,
            startDate: addDays(task.startDate, days),
            endDate: addDays(task.endDate, days),
          });
          queue.push(task.id);
        }
      }
      along.set(groupId, below);
    }

    const everything = [...sent, ...[...along.values()].flat()];
    const before = new Map(everything.map((move) => [move.id, byId.get(move.id)!]));
    const ticket = new Map<string, number>();
    for (const move of sent) {
      const next = (saveCounter.get(move.id) ?? 0) + 1;
      saveCounter.set(move.id, next);
      ticket.set(move.id, next);
    }
    const newest = (id: string) => saveCounter.get(id) === ticket.get(id);

    // Optimistic: the store has the new dates before any request leaves.
    const moved = new Map(everything.map((move) => [move.id, move]));
    set((state) => ({
      tasks: state.tasks.map((task) => {
        const move = moved.get(task.id);
        return move ? { ...task, startDate: move.startDate, endDate: move.endDate } : task;
      }),
    }));

    const saves = sent.map((move) =>
      tasksApi
        .updateTask(move.id, { startDate: move.startDate, endDate: move.endDate })
        .then((saved) => {
          if (!newest(move.id)) return;
          set((state) => ({
            tasks: state.tasks.map((task) => (task.id === saved.id ? saved : task)),
          }));
        })
        .catch((error: unknown) => {
          if (!newest(move.id)) return;
          const back = new Map(
            [move.id, ...(along.get(move.id) ?? []).map((task) => task.id)].map((id) => [
              id,
              before.get(id),
            ]),
          );
          set((state) => ({
            tasks: state.tasks.map((task) => back.get(task.id) ?? task),
          }));
          toast.error("Couldn't save the new dates", {
            description: messageOf(error, 'The task went back to its old dates.'),
          });
        }),
    );
    // The server may have moved more than was sent: tasks that follow a moved one through a
    // dependency, a move held back by a link, a group's tasks.
    if (get().dependencies.length > 0 || shifts.size > 0) {
      void Promise.allSettled(saves).then(() => get().refreshTasks());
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
      dependencies: state.dependencies.filter(
        (link) => !gone.has(link.fromTaskId) && !gone.has(link.toTaskId),
      ),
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
