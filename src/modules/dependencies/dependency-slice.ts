import { ROUTES } from '../../shared/api/routes';
import type { StateCreator } from 'zustand';
import { send } from '../../shared/api';
import { messageOf } from '../../shared/api/core/errors';
import type {
  Dependency,
  DependencyType,
  RowChanges,
  UpdateDependencyDto,
} from '../../shared/api/types';
import { noteDeleted, splitWritten } from '../../shared/store/row-changes';

// The links between the shown project's tasks (the chart's arrows), and changing them. The list
// is loaded together with the tasks (tasks/task-slice.ts: fetchTasks, refreshTasks),
// because the server moves tasks when a link needs it and the two must always match.

export interface DependencySlice {
  /** The links between the tasks of `tasksProjectId`: the arrows of the chart. */
  dependencies: Dependency[];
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
}

/** What this slice reads from the task slice (described here, so this feature imports none). */
interface TasksState {
  tasksProjectId: string | null;
  refreshTasks: (options?: { unlessSaving?: boolean }) => Promise<boolean>;
  applyTaskChanges: (projectId: string, changes: RowChanges | undefined) => boolean;
}

export const createDependencySlice: StateCreator<
  DependencySlice & TasksState,
  [],
  [],
  DependencySlice
> = (set, get) => ({
  dependencies: [],

  createDependency: async (fromId, toId, type = 'FS', lagDays = 0) => {
    try {
      const [link, changes] = splitWritten(
        await send('post', ROUTES.dependencies.root, {
          body: {
            fromTaskId: fromId,
            toTaskId: toId,
            type,
            lagDays,
          },
        }),
      );
      set((state) =>
        state.tasksProjectId === link.projectId
          ? { dependencies: [...state.dependencies, link] }
          : state,
      );
      // A successor that was too early has been moved by the server: the answer has it (backend
      // #75), or the tasks are loaded again.
      if (!get().applyTaskChanges(link.projectId, changes)) void get().refreshTasks();
      return null;
    } catch (error) {
      return messageOf(error);
    }
  },

  updateDependency: async (id, patch) => {
    try {
      const [saved, changes] = splitWritten(
        await send('patch', ROUTES.dependencies.byId, { params: { path: { id } }, body: patch }),
      );
      set((state) => ({
        dependencies: state.dependencies.map((link) => (link.id === saved.id ? saved : link)),
      }));
      if (!get().applyTaskChanges(saved.projectId, changes)) void get().refreshTasks();
      return null;
    } catch (error) {
      return messageOf(error);
    }
  },

  removeDependency: async (id) => {
    try {
      await send('delete', ROUTES.dependencies.byId, { params: { path: { id } } });
      noteDeleted([id]);
      set((state) => ({ dependencies: state.dependencies.filter((link) => link.id !== id) }));
      return null;
    } catch (error) {
      return messageOf(error);
    }
  },
});
