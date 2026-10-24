import type { StateCreator } from 'zustand';
import { send } from '../../../shared/api';
import { ROUTES } from '../../../shared/api/routes';
import { messageOf } from '../../../shared/api/core/errors';
import { toast } from '../../../shared/store/toast-store';
import type { LinksState, TaskSlice } from '../task-slice';
import { savesInFlight } from '../../../shared/api/core/client';
import { ConflictError } from '../../../shared/api/core/errors';
import type { RowChanges } from '../../../shared/api/types';
import { splitWritten } from '../../../shared/store/row-changes';
import { DAY_MS } from '../../../shared/utils/date';
import { byPlace, sameTask } from '../lib/task-compare';
import { noteMove } from '../lib/task-sync';
import type { TaskDates } from '../task-slice';

// Counts the saves sent per task. Several drags of one task can be in flight at once; only the
// newest one may overwrite the store with its answer or put the old dates back.
const saveCounter = new Map<string, number>();

/** Moving tasks: a drag on the chart, and a move in the list. */
export const createTaskMoveSlice: StateCreator<
  TaskSlice & LinksState,
  [],
  [],
  Pick<TaskSlice, 'moveTasks' | 'moveTaskTo'>
> = (set, get) => ({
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
    noteMove();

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
    noteMove();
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
});
