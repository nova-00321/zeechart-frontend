import type { StateCreator } from 'zustand';
import { send } from '../../../shared/api';
import { ROUTES } from '../../../shared/api/routes';
import { messageOf } from '../../../shared/api/core/errors';
import { toast } from '../../../shared/store/toast-store';
import type { LinksState, TaskSlice } from '../task-slice';
import { ApiError, ConflictError } from '../../../shared/api/core/errors';
import { noteDeleted, splitWritten } from '../../../shared/store/row-changes';
import { deletedHere, refusedWhileBusy } from '../lib/task-sync';
import type { Task } from '../../../shared/api/types';

/** Adding, changing and deleting tasks. */
export const createTaskEditSlice: StateCreator<
  TaskSlice & LinksState,
  [],
  [],
  Pick<
    TaskSlice,
    'createTask' | 'updateTask' | 'changeTaskType' | 'deleteTasks' | 'setTasksPriority'
  >
> = (set, get) => ({
  createTask: async (input) => {
    if (get().taskCreating) return refusedWhileBusy(null);
    set({ taskCreating: true });
    try {
      const [task, changes] = splitWritten(await send('post', ROUTES.tasks.root, { body: input }));
      set((state) => ({
        // The new task goes last (the server gives it the next order), but only if that
        // project's list is the one on screen.
        tasks: state.tasksProjectId === task.projectId ? [...state.tasks, task] : state.tasks,
        taskCreating: false,
      }));
      // A group it went into was fitted to it (backend #75: the rows the write changed).
      get().applyTaskChanges(task.projectId, changes);
      toast.success('Task added', { description: `“${task.name}” was added.` });
      return task;
    } catch (error) {
      set({ taskCreating: false });
      toast.error("Couldn't add the task", {
        description: messageOf(error),
      });
      return null;
    }
  },

  updateTask: async (id, patch, failure) => {
    try {
      const [saved, changes] = splitWritten(
        await send('patch', ROUTES.tasks.byId, { params: { path: { id } }, body: patch }),
      );
      set((state) => ({ tasks: state.tasks.map((task) => (task.id === saved.id ? saved : task)) }));
      // New dates can move other tasks (a group's tasks, the successors of a linked task), and a
      // new progress changes the groups above (their average, backend #80): the answer has them
      // (backend #75). When it doesn't (too many), they are loaded again.
      const movesOthers =
        ((patch.startDate || patch.endDate) &&
          (saved.type === 'group' || saved.parentId || get().dependencies.length > 0)) ||
        (patch.progress !== undefined && saved.parentId);
      if (!get().applyTaskChanges(saved.projectId, changes) && movesOthers) {
        void get().refreshTasks();
      }
      return true;
    } catch (error) {
      if (failure) failure.conflict = error instanceof ConflictError;
      toast.error("Couldn't save the task", {
        description: messageOf(error),
      });
      return false;
    }
  },

  changeTaskType: async (id, type) => {
    try {
      const [saved, changes] = splitWritten(
        await send('patch', ROUTES.tasks.type, { params: { path: { id } }, body: { type } }),
      );
      set((state) => ({ tasks: state.tasks.map((task) => (task.id === saved.id ? saved : task)) }));
      // A milestone is one day: its end (and the groups around it) may have changed.
      if (!get().applyTaskChanges(saved.projectId, changes)) await get().refreshTasks();
      return true;
    } catch (error) {
      toast.error("Couldn't change the type", {
        description: messageOf(error),
      });
      return false;
    }
  },

  deleteTasks: async (ids) => {
    if (ids.length === 0) return false;
    if (get().tasksBusy) return refusedWhileBusy(false);
    set({ tasksBusy: true });
    const insideGroup = ids.some((id) => get().tasks.find((task) => task.id === id)?.parentId);
    // One after the other: each delete fits the group the task was in to what is left, and two
    // doing that at once could each leave out the other's change.
    const results: PromiseSettledResult<unknown>[] = [];
    for (const id of ids) {
      try {
        results.push({
          status: 'fulfilled',
          value: await send('delete', ROUTES.tasks.byId, { params: { path: { id } } }),
        });
      } catch (reason) {
        results.push({ status: 'rejected', reason });
      }
    }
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
    for (const id of gone) deletedHere.add(id);
    noteDeleted(gone);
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
    // The group a deleted task was in is smaller now: show the dates the server worked out.
    if (insideGroup) void get().refreshTasks();
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) {
      toast.error(`Couldn't delete ${ids.length - gone.size} of ${ids.length} tasks`, {
        description: messageOf(failed.reason),
      });
      return false;
    }
    toast.success(ids.length === 1 ? 'Task deleted' : `${ids.length} tasks deleted`);
    return true;
  },

  setTasksPriority: async (ids, priority) => {
    if (ids.length === 0) return false;
    if (get().tasksBusy) return refusedWhileBusy(false);
    set({ tasksBusy: true });
    const results = await Promise.allSettled(
      ids.map((id) =>
        send('patch', ROUTES.tasks.byId, { params: { path: { id } }, body: { priority } }),
      ),
    );
    const updated = new Map<string, Task>();
    for (const result of results) {
      // A priority moves nothing else: only the row itself is kept (without its `changes`).
      if (result.status === 'fulfilled')
        updated.set(result.value.id, splitWritten(result.value)[0]);
    }
    set((state) => ({
      tasks: state.tasks.map((task) => updated.get(task.id) ?? task),
      tasksBusy: false,
    }));
    const failed = results.find((result) => result.status === 'rejected');
    if (failed) {
      toast.error("Couldn't change the priority of every task", {
        description: messageOf(failed.reason),
      });
      return false;
    }
    toast.success(
      ids.length === 1 ? 'Priority changed' : `Priority changed for ${ids.length} tasks`,
    );
    return true;
  },
});
