import { DAY_MS } from '../../shared/utils/date';
import { ROUTES } from '../../shared/api/routes';
import type { StateCreator } from 'zustand';
import { savesDone, savesInFlight, savesStarted } from '../../shared/api/core/client';
import { ApiError, ConflictError, messageOf } from '../../shared/api/core/errors';
import { send } from '../../shared/api';
import type { TaskPriority, TaskType } from './lib/task-options';
import type {
  CreateTaskDto,
  Dependency,
  RowChanges,
  Task,
  UpdateTaskDto,
  Written,
} from '../../shared/api/types';
import type { LoadStatus } from '../projects';
import { loadOrder } from '../../shared/store/load-order';
import { applyRows, noteDeleted, splitWritten } from '../../shared/store/row-changes';
import { toast } from '../../shared/store/toast-store';
import { buildTaskTree, type TaskNode } from './lib/task-tree';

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
 * Whether two copies of a task are the same as far as anything on screen goes. The server's answer
 * to a save differs from what the app already shows only in `updatedAt`; putting it in the store
 * anyway makes the chart rebuild itself (its bars vanish for a moment) to draw the same thing.
 */
function sameTask(a: Task, b: Task): boolean {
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

const sameTasks = (a: readonly Task[], b: readonly Task[]) =>
  a.length === b.length && a.every((task, index) => sameTask(task, b[index]!));

const sameLink = (link: Dependency, other: Dependency) =>
  link.id === other.id &&
  link.fromTaskId === other.fromTaskId &&
  link.toTaskId === other.toTaskId &&
  link.type === other.type &&
  link.lagDays === other.lagDays;

const sameLinks = (a: readonly Dependency[], b: readonly Dependency[]) =>
  a.length === b.length && a.every((link, index) => sameLink(link, b[index]!));

/** The order of the links, as the server lists them: oldest first. */
const byCreation = (a: Dependency, b: Dependency) =>
  a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

/** The order of a level, as the server keeps it: order, then creation, then id. */
const byPlace = (a: Task, b: Task) =>
  a.order - b.order || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

// Counts the saves sent per task. Several drags of one task can be in flight at once; only the
// newest one may overwrite the store with its answer or put the old dates back.
const saveCounter = new Map<string, number>();
// Counts the drags. A reload that began before the latest drag must not put its answer over the
// dates that drag has already drawn.
let moveCount = 0;
// The loads of the task list (fetchTasks and refreshTasks alike): a late, older answer is dropped.
const taskLoads = loadOrder();

/**
 * Another add, or a change of several tasks, is still being saved: this one waits for nothing and
 * is not done, so say so (two at once could each undo the other's change).
 */
const refusedWhileBusy = <T>(result: T): T => {
  toast.info('Wait for the last change to finish', {
    description: 'Another change of the tasks is still being saved. Try again in a moment.',
  });
  return result;
};

/** Tasks this tab deleted: their Edit dialog closes without "This task was deleted". */
export const deletedHere = new Set<string>();

/**
 * The links of the shown project: loaded here, together with the tasks (the server moves tasks when
 * a link needs it, so the two must always match), and kept by dependencies, which changes
 * them. Described here so this feature imports none.
 */
interface LinksState {
  dependencies: Dependency[];
}

export const createTaskSlice: StateCreator<TaskSlice & LinksState, [], [], TaskSlice> = (
  set,
  get,
) => ({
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
      // New dates can move other tasks (a group's tasks, the successors of a linked task): the
      // answer has them (backend #75). When it doesn't (too many), they are loaded again.
      if (
        !get().applyTaskChanges(saved.projectId, changes) &&
        (patch.startDate || patch.endDate) &&
        (saved.type === 'group' || saved.parentId || get().dependencies.length > 0)
      ) {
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

  refreshTasks: async (options) => {
    const projectId = get().tasksProjectId;
    if (!projectId) return true;
    const startedAt = moveCount;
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
      if (startedAt !== moveCount) return false;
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
    moveCount++;

    // A group moved by the same number of days at both ends takes its tasks along. The server
    // does that, so the chart's separate entries for those tasks are dropped (applying both would
    // move them twice); the store moves them now so that nothing waits for the answer.
    const dayOf = (date: string) => Date.parse(date.slice(0, 10)) / DAY_MS;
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
    // A group the chart stretched or shrank only to fit a task it holds is the chart's own sum, and
    // the server makes the same sum (a group is the days of its tasks). Sending it as well could be
    // refused when the server's answer differs (a task it pushed along), and undo the drag. The
    // store shows it at once, and the stored dates are loaded again when the saves are done.
    const hasTaskEntry = moves.some((move) => byId.get(move.id)?.type !== 'group');
    const isFit = (id: string) => byId.get(id)?.type === 'group' && !shifts.has(id) && hasTaskEntry;
    const fitted = moves.filter((move) => isFit(move.id) && !shiftedAbove(move.id));
    const sent = moves.filter((move) => !shiftedAbove(move.id) && !isFit(move.id));
    // Group id -> the tasks below it that move with it, with their new dates.
    const along = new Map<string, TaskDates[]>();
    const addDays = (date: string, days: number) =>
      new Date((dayOf(date) + days) * DAY_MS).toISOString().slice(0, 10);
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

    const everything = [...sent, ...fitted, ...[...along.values()].flat()];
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

    // What the server has taken so far, in the order it took it.
    const done: TaskDates[] = [];
    // The rows each save changed (backend #75), in the order the answers came; undefined: too many.
    const written: (RowChanges | undefined)[] = [];
    const projectId = get().tasksProjectId;
    const save = async (move: TaskDates) => {
      const [saved, changes] = splitWritten(
        await send('patch', ROUTES.tasks.byId, {
          params: { path: { id: move.id } },
          body: {
            startDate: move.startDate,
            endDate: move.endDate,
          },
        }),
      );
      done.push(move);
      written.push(changes);
      if (!newest(move.id)) return;
      set((state) => {
        const shown = state.tasks.find((task) => task.id === saved.id);
        // Already shown as saved: nothing to change (see sameTask).
        if (shown && sameTask(shown, saved)) return state;
        return { tasks: state.tasks.map((task) => (task.id === saved.id ? saved : task)) };
      });
    };
    // A group's new range is only right if the task that caused it was saved: the server accepts
    // a range that leaves a task out, and then nothing puts it right. So the tasks go first, the
    // groups after them (the deepest first), and the first failure puts the whole drag back.
    const isGroup = (id: string) => byId.get(id)?.type === 'group';
    const depth = (id: string) => {
      let levels = 0;
      for (let up = byId.get(id)?.parentId; up; up = byId.get(up)?.parentId) levels++;
      return levels;
    };
    const groups = sent
      .filter((move) => isGroup(move.id))
      .sort((a, b) => depth(b.id) - depth(a.id));
    // After a failure, what the server already took is sent back to the old dates: the tasks first,
    // then the groups (a group's old range covers its tasks' old dates, but not always their new
    // ones). Every group of the drag is sent back, also one whose own save failed: the server
    // stretched it when it saved the task inside. A task with a newer drag in flight is left to that
    // drag. This can fail too, so the stored dates are loaded again afterwards either way.
    const undoSaved = async () => {
      const undo = [...done.filter((move) => !isGroup(move.id)), ...groups];
      for (const move of undo) {
        const old = before.get(move.id);
        if (!old || !newest(move.id)) continue;
        await send('patch', ROUTES.tasks.byId, {
          params: { path: { id: move.id } },
          body: {
            startDate: old.startDate.slice(0, 10),
            endDate: old.endDate.slice(0, 10),
          },
        }).catch(() => undefined);
      }
    };
    const saves = (async () => {
      let failed = false;
      let reason: unknown;
      const first = await Promise.allSettled(sent.filter((move) => !isGroup(move.id)).map(save));
      const rejected = first.find((result) => result.status === 'rejected');
      if (rejected) {
        failed = true;
        reason = rejected.reason;
      } else {
        for (const move of groups) {
          try {
            await save(move);
          } catch (error) {
            failed = true;
            // A conflict on one group: the others are still saved (the dialog settles that one).
            // Any other failure stops here, and the whole drag goes back.
            if (error instanceof ConflictError) {
              reason = error;
              continue;
            }
            reason = error;
            break;
          }
        }
      }
      if (!failed) return true;
      // Someone else changed one of them meanwhile: the conflict dialog asks what to keep (theirs:
      // the board shows what the server has; mine: that save is sent again, which completes the
      // move). So nothing is sent back here, which would leave "Use mine" with half a move.
      if (reason instanceof ConflictError) return false;
      const back = new Map(
        everything.filter((move) => newest(move.id)).map((move) => [move.id, before.get(move.id)]),
      );
      set((state) => ({
        tasks: state.tasks.map((task) => back.get(task.id) ?? task),
      }));
      toast.error("Couldn't save the new dates", {
        description: messageOf(reason, 'The task went back to its old dates.'),
      });
      await undoSaved();
      return false;
    })();
    // The server may have moved more than was sent: tasks that follow a moved one through a
    // dependency, a move held back by a link, a group's tasks. Each answer says which (backend
    // #75): put in once every save has answered and no other save of this tab is out (a newer drag
    // of the same task would otherwise be drawn back for a moment). Otherwise, and after a failure
    // (part of the drag may have been saved), the stored dates are loaded again.
    void saves.then((saved) => {
      if (saved && projectId && written.every(Boolean) && !savesInFlight()) {
        for (const changes of written) get().applyTaskChanges(projectId, changes);
        return;
      }
      if (!saved || get().dependencies.length > 0 || shifts.size > 0 || fitted.length > 0) {
        void get().refreshTasks();
      }
    });
  },

  moveTaskTo: async (id, parentId, index) => {
    const before = get().tasks;
    const task = before.find((candidate) => candidate.id === id);
    if (!task) return false;
    // The level it goes to, in its new order, numbered 1, 2, 3... as the server will.
    const level = before
      .filter((candidate) => candidate.parentId === parentId && candidate.id !== id)
      .sort(byPlace);
    level.splice(Math.min(index, level.length), 0, task);
    const orderOf = new Map(level.map((item, position) => [item.id, position + 1]));
    // Nothing to do when it is already there.
    if (task.parentId === parentId && level.every((item) => item.order === orderOf.get(item.id))) {
      return true;
    }
    // Counts as a drag: a reload that began before it must not put the old order back.
    moveCount++;
    set((state) => ({
      tasks: state.tasks.map((candidate) => {
        // A plain task it goes into becomes a group (the server does the same).
        if (candidate.id === parentId && candidate.type === 'task') {
          return { ...candidate, type: 'group' };
        }
        return orderOf.has(candidate.id)
          ? {
              ...candidate,
              parentId: candidate.id === id ? parentId : candidate.parentId,
              order: orderOf.get(candidate.id)!,
            }
          : candidate;
      }),
    }));
    try {
      const [, changes] = splitWritten(
        await send('patch', ROUTES.tasks.move, {
          params: { path: { id } },
          body: { parentId, index },
        }),
      );
      // The groups it left and joined were fitted to their tasks, and its level numbered again:
      // the answer has them (backend #75); otherwise the stored ones are loaded.
      if (!get().applyTaskChanges(task.projectId, changes)) await get().refreshTasks();
      return true;
    } catch (error) {
      // Back where they were: only what this move changed (their place, its group, and the type of
      // a task it went into), not anything else saved meanwhile.
      const was = new Map(before.map((item) => [item.id, item]));
      set((state) => ({
        tasks: state.tasks.map((candidate) => {
          const old = was.get(candidate.id);
          if (!old) return candidate;
          // The task it went into: only its type (a plain task became a group for it).
          if (!orderOf.has(candidate.id)) {
            return candidate.id === parentId ? { ...candidate, type: old.type } : candidate;
          }
          return { ...candidate, parentId: old.parentId, order: old.order, type: old.type };
        }),
      }));
      toast.error("Couldn't move the task", {
        description: messageOf(error, 'It went back to where it was.'),
      });
      void get().refreshTasks();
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

  duplicateTask: async (id) => {
    const { tasks, tasksProjectId, tasksBusy } = get();
    const root = tasks.find((task) => task.id === id);
    if (!root || !tasksProjectId) return false;
    if (tasksBusy) return refusedWhileBusy(false);
    set({ tasksBusy: true });
    // The rows each save changed (backend #75); undefined: too many to send.
    const written: (RowChanges | undefined)[] = [];
    // Parents are created before their children, so the copies can point at the new parent ids.
    const copyTree = async (
      source: Task,
      parentId: string | null,
      name: string,
    ): Promise<string> => {
      const [copy, changes] = splitWritten(
        await send('post', ROUTES.tasks.root, {
          body: {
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
          },
        }),
      );
      written.push(changes);
      if (get().tasksProjectId === tasksProjectId) {
        set((state) => ({ tasks: [...state.tasks, copy] }));
      }
      for (const child of tasks.filter((task) => task.parentId === source.id)) {
        await copyTree(child, copy.id, child.name);
      }
      return copy.id;
    };
    try {
      const copyId = await copyTree(root, root.parentId, `${root.name} (copy)`.slice(0, 255));
      // Right after the original, not at the end of the list.
      const level = tasks.filter((task) => task.parentId === root.parentId).sort(byPlace);
      const after = level.findIndex((task) => task.id === root.id) + 1;
      written.push(
        splitWritten(
          await send('patch', ROUTES.tasks.move, {
            params: { path: { id: copyId } },
            body: { parentId: root.parentId, index: after },
          }),
        )[1],
      );
      // The groups the copies went into, and the level numbered again (backend #75); otherwise
      // the stored tasks are loaded again.
      if (written.every(Boolean)) {
        for (const changes of written) get().applyTaskChanges(tasksProjectId, changes);
      } else {
        await get().refreshTasks();
      }
      set({ tasksBusy: false });
      toast.success('Task duplicated');
      return true;
    } catch (error) {
      set({ tasksBusy: false });
      toast.error("Couldn't duplicate the task", {
        description: messageOf(error),
      });
      return false;
    }
  },

  releaseGroup: async (id) => {
    const { tasks, tasksProjectId, tasksBusy } = get();
    const group = tasks.find((task) => task.id === id);
    if (!group || group.type !== 'group' || !tasksProjectId) return false;
    if (tasksBusy) return refusedWhileBusy(false);
    set({ tasksBusy: true });
    try {
      // Its tasks take its place in its level, in their order, before it goes.
      const at = tasks
        .filter((task) => task.parentId === group.parentId)
        .sort(byPlace)
        .indexOf(group);
      const children = tasks.filter((task) => task.parentId === id).sort(byPlace);
      for (const [i, child] of children.entries()) {
        await send('patch', ROUTES.tasks.move, {
          params: { path: { id: child.id } },
          body: { parentId: group.parentId, index: at + i },
        });
      }
      await send('delete', ROUTES.tasks.byId, { params: { path: { id } } });
      noteDeleted([id]);
      // A delete answers with no rows (204): the list is loaded again.
      const fresh = await send('get', ROUTES.tasks.root, {
        params: { query: { projectId: tasksProjectId } },
      });
      if (get().tasksProjectId === tasksProjectId) {
        // Its links went with it (the server deletes them): not left pointing at nothing.
        set((state) => ({
          tasks: fresh,
          dependencies: state.dependencies.filter(
            (link) => link.fromTaskId !== id && link.toTaskId !== id,
          ),
        }));
      }
      set({ tasksBusy: false });
      toast.success('Group released', {
        description: `“${group.name}” was removed; its tasks are kept.`,
      });
      return true;
    } catch (error) {
      set({ tasksBusy: false });
      // Some tasks may have been moved before it failed: show what the server has.
      void get().refreshTasks();
      toast.error("Couldn't release the group", {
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
    // In the order the list shows them (depth first), which they keep inside the group.
    const shown: Task[] = [];
    const walk = (nodes: TaskNode[]) =>
      nodes.forEach((node) => {
        shown.push(node.task);
        walk(node.children);
      });
    walk(buildTaskTree(tasks));
    const members = shown.filter((task) => picked.has(task.id) && !hasPickedAncestor(task));
    const first = members[0];
    if (!first || !tasksProjectId) return false;
    if (tasksBusy) return refusedWhileBusy(false);
    set({ tasksBusy: true });
    // Once the group exists, a retry would make a second one: resolve true from then on (the
    // dialog closes), even when moving the tasks into it, or the reload, failed.
    let made = false;
    const days = (task: Task) => [task.startDate.slice(0, 10), task.endDate.slice(0, 10)] as const;
    try {
      // The group covers every member's dates (ISO dates sort as text).
      const [group, created] = splitWritten(
        await send('post', ROUTES.tasks.root, {
          body: {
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
          },
        }),
      );
      made = true;
      // One after another, each after the ones already in (backend #57: /move is the one way to
      // change a group). A failed one doesn't stop the rest.
      const results: PromiseSettledResult<Written<Task>>[] = [];
      let moved = 0;
      for (const task of members) {
        try {
          results.push({
            status: 'fulfilled',
            value: await send('patch', ROUTES.tasks.move, {
              params: { path: { id: task.id } },
              body: { parentId: group.id, index: moved },
            }),
          });
          moved += 1;
        } catch (reason) {
          results.push({ status: 'rejected', reason });
        }
      }
      // Several tasks changed at once: the rows each write changed (backend #75), or, when one
      // couldn't send them (or failed), the list loaded again.
      const written = [
        created,
        ...results.map((result) =>
          result.status === 'fulfilled' ? splitWritten(result.value)[1] : undefined,
        ),
      ];
      if (written.every(Boolean)) {
        for (const changes of written) get().applyTaskChanges(tasksProjectId, changes);
      } else {
        const fresh = await send('get', ROUTES.tasks.root, {
          params: { query: { projectId: tasksProjectId } },
        });
        if (get().tasksProjectId === tasksProjectId) set({ tasks: fresh });
      }
      set({ tasksBusy: false });
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) {
        toast.error("Couldn't move every task into the group", {
          description: messageOf(failed.reason),
        });
        return true;
      }
      toast.success('Group created', {
        description: `“${name}” now holds ${members.length} ${members.length === 1 ? 'item' : 'items'}.`,
      });
      return true;
    } catch (error) {
      set({ tasksBusy: false });
      // The group may exist already (only the reload failed): show what the server has, so a retry
      // does not make a second one.
      void get().refreshTasks();
      toast.error(made ? "Couldn't finish the group" : "Couldn't create the group", {
        description: messageOf(error),
      });
      return made;
    }
  },
});
