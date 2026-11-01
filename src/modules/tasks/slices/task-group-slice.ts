import type { StateCreator } from 'zustand';
import { send } from '../../../shared/api';
import { ROUTES } from '../../../shared/api/routes';
import { messageOf } from '../../../shared/api/core/errors';
import { toast } from '../../../shared/store/toast-store';
import type { LinksState, TaskSlice } from '../task-slice';
import type { Task, Written } from '../../../shared/api/types';
import { noteDeleted, splitWritten } from '../../../shared/store/row-changes';
import { byPlace } from '../lib/task-compare';
import { copyName, fitName } from '../lib/task-rules';
import { refusedWhileBusy } from '../lib/task-sync';
import { buildTaskTree, type TaskNode } from '../lib/task-tree';
import type { TaskPriority, TaskType } from '../lib/task-options';
import type { RowChanges } from '../../../shared/api/types';

/** Copying tasks, and making and releasing groups. */
export const createTaskGroupSlice: StateCreator<
  TaskSlice & LinksState,
  [],
  [],
  Pick<TaskSlice, 'duplicateTask' | 'releaseGroup' | 'groupTasks'>
> = (set, get) => ({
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
            // A group's is the average of its tasks (backend #80): the server sets it.
            ...(source.type === 'group' ? {} : { progress: source.progress }),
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
        // A child named before the 40-character limit (#104) is copied with its name cut to it:
        // the copy is a new task, so the server holds it to the limit.
        await copyTree(child, copy.id, fitName(child.name));
      }
      return copy.id;
    };
    try {
      const copyId = await copyTree(root, root.parentId, copyName(root.name));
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
