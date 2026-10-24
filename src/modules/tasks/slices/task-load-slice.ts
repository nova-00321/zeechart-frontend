import type { StateCreator } from 'zustand';
import { send } from '../../../shared/api';
import { ROUTES } from '../../../shared/api/routes';
import { messageOf } from '../../../shared/api/core/errors';
import { toast } from '../../../shared/store/toast-store';
import type { LinksState, TaskSlice } from '../task-slice';
import { savesDone, savesInFlight, savesStarted } from '../../../shared/api/core/client';
import type { Dependency } from '../../../shared/api/types';
import { applyRows, noteDeleted } from '../../../shared/store/row-changes';
import { byCreation, byPlace, sameLink, sameLinks, sameTask, sameTasks } from '../lib/task-compare';
import { movesStarted, taskLoads } from '../lib/task-sync';

/** Loading the task list (with the links), and what is checked. */
export const createTaskLoadSlice: StateCreator<
  TaskSlice & LinksState,
  [],
  [],
  Pick<
    TaskSlice,
    | 'tasks'
    | 'tasksProjectId'
    | 'tasksStatus'
    | 'taskCreating'
    | 'tasksBusy'
    | 'checkedTaskIds'
    | 'setCheckedTaskIds'
    | 'uncheckTasks'
    | 'fetchTasks'
    | 'clearTasks'
    | 'refreshTasks'
    | 'applyTaskChanges'
  >
> = (set, get) => ({
  tasks: [],
  tasksProjectId: null,
  tasksStatus: 'idle',
  taskCreating: false,
  tasksBusy: false,
  checkedTaskIds: [],
  setCheckedTaskIds: (ids) => set({ checkedTaskIds: ids }),
  uncheckTasks: (ids) =>
    set((state) => ({ checkedTaskIds: state.checkedTaskIds.filter((id) => !ids.includes(id)) })),

  fetchTasks: async (projectId) => {
    // React StrictMode runs effects twice in development; don't send two requests.
    if (get().tasksStatus === 'loading' && get().tasksProjectId === projectId) return;
    const load = taskLoads.start();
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
        send('get', ROUTES.tasks.root, { params: { query: { projectId } } }),
        send('get', ROUTES.dependencies.root, { params: { query: { projectId } } }).catch(
          (error: unknown) => {
            console.error(error);
            return [] as Dependency[];
          },
        ),
      ]);
      // The user may have picked another project while this was loading: ignore the late answer.
      if (get().tasksProjectId !== projectId) return;
      // A newer load of it (A → B → A, or a refresh) already answered: this one is older.
      if (!taskLoads.show(load)) return;
      set({ tasks, dependencies, tasksStatus: 'ready' });
    } catch (error) {
      if (get().tasksProjectId !== projectId || taskLoads.outdated(load)) return;
      set({ tasksStatus: 'error' });
      toast.error("Couldn't load the tasks", {
        description: messageOf(error),
        // Only while that project is still the one on screen: the toast outlives a project switch.
        action: {
          label: 'Retry',
          onClick: () => {
            if (get().tasksProjectId === projectId) void get().fetchTasks(projectId);
          },
        },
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

  refreshTasks: async (options) => {
    const projectId = get().tasksProjectId;
    if (!projectId) return true;
    const startedAt = movesStarted();
    // A save of this tab out now, or started while loading, may make the answer out of date.
    if (options?.unlessSaving && savesInFlight()) return false;
    const savesAtStart = savesStarted();
    const load = taskLoads.start();
    try {
      const [tasks, dependencies] = await Promise.all([
        send('get', ROUTES.tasks.root, { params: { query: { projectId } } }),
        send('get', ROUTES.dependencies.root, { params: { query: { projectId } } }),
      ]);
      if (get().tasksProjectId !== projectId) return true;
      if (startedAt !== movesStarted()) return false;
      // A save of this tab began while this loaded: the answer may be from before it, and would
      // put back what was just changed (this tab is never sent its own changes). Dropped. Asked for
      // by this tab after a save of its own: loaded again once its saves have their answers.
      if (savesStarted() !== savesAtStart) {
        if (options?.unlessSaving || options?.again) return false;
        await savesDone();
        return get().refreshTasks({ again: true });
      }
      // A newer load already answered (a refresh, or opening the project again): this is older.
      if (!taskLoads.show(load)) return true;
      // Newer than a load still on its way, it is what that one would show: no longer loading.
      if (get().tasksStatus === 'loading') set({ tasksStatus: 'ready' });
      // The server agrees with what is shown (the usual case after a drag): change nothing.
      const state = get();
      if (sameTasks(state.tasks, tasks) && sameLinks(state.dependencies, dependencies)) return true;
      set({ tasks, dependencies });
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  },

  applyTaskChanges: (projectId, changes) => {
    if (!changes) return false;
    if (get().tasksProjectId !== projectId) return true;
    noteDeleted([...(changes.tasks?.delete ?? []), ...(changes.dependencies?.delete ?? [])]);
    set((state) => {
      const tasks = applyRows(state.tasks, changes.tasks, { same: sameTask, order: byPlace });
      const dependencies = applyRows(state.dependencies, changes.dependencies, {
        same: sameLink,
        order: byCreation,
      });
      return tasks === state.tasks && dependencies === state.dependencies
        ? state
        : { tasks, dependencies };
    });
    return true;
  },
});
