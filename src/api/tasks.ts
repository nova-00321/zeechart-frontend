import { api } from './client';
import { call, callNoContent } from './errors';
import type { CreateTaskDto, Task, UpdateTaskDto, Written } from './types';

const GONE = { 404: 'That task no longer exists.' };

/** GET /tasks?projectId=: the project's tasks as a flat list, ordered by `order`. */
export const listTasks = (projectId: string): Promise<Task[]> =>
  call(() => api.GET('/tasks', { params: { query: { projectId } } }), "Couldn't load the tasks.");

/** POST /tasks. A 400 carries the reason (for example an end date before the start date). */
export const createTask = (body: CreateTaskDto) =>
  call(() => api.POST('/tasks', { body }), "Couldn't add the task.") as Promise<Written<Task>>;

/** DELETE /tasks/:id. Sub-tasks of a deleted group are kept and become top-level. */
export const deleteTask = (id: string) =>
  callNoContent(
    () => api.DELETE('/tasks/{id}', { params: { path: { id } } }),
    "Couldn't delete the task.",
    { byStatus: GONE },
  );

/** PATCH /tasks/:id: change any of name, description, dates, progress, priority and color. */
export const updateTask = (id: string, body: UpdateTaskDto) =>
  call(
    () => api.PATCH('/tasks/{id}', { params: { path: { id } }, body }),
    "Couldn't save the task.",
    GONE,
  ) as Promise<Written<Task>>;

/**
 * PATCH /tasks/:id/move: put the task at `index` among the tasks of `parentId` (null: the top
 * level). The server numbers that level again, and fits the groups when the parent changed.
 */
export const moveTask = (id: string, parentId: string | null, index: number) =>
  call(
    () => api.PATCH('/tasks/{id}/move', { params: { path: { id } }, body: { parentId, index } }),
    "Couldn't move the task.",
  ) as Promise<Written<Task>>;

/** PATCH /tasks/:id/type. A group with tasks in it cannot become a task (400 says so). */
export const changeTaskType = (id: string, type: 'task' | 'milestone' | 'group') =>
  call(
    () => api.PATCH('/tasks/{id}/type', { params: { path: { id } }, body: { type } }),
    "Couldn't change the task's type.",
  ) as Promise<Written<Task>>;
