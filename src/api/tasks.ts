import { api } from './client';
import { ApiError, failureMessage, request } from './errors';
import type { CreateTaskDto, Task, UpdateTaskDto, Written } from './types';

/** GET /tasks?projectId=: the project's tasks as a flat list, ordered by `order`. */
export async function listTasks(projectId: string): Promise<Task[]> {
  const { data, error, response } = await request(() =>
    api.GET('/tasks', { params: { query: { projectId } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load the tasks."),
      response.status,
    );
  }
  return data;
}

/** POST /tasks. A 400 carries the reason (for example an end date before the start date). */
export async function createTask(body: CreateTaskDto): Promise<Written<Task>> {
  const { data, error, response } = await request(() => api.POST('/tasks', { body }));
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't add the task."),
      response.status,
    );
  }
  return data as Written<Task>;
}

/** DELETE /tasks/:id. Sub-tasks of a deleted group are kept and become top-level. */
export async function deleteTask(id: string): Promise<void> {
  const { error, response } = await request(() =>
    api.DELETE('/tasks/{id}', { params: { path: { id } } }),
  );
  if (!response.ok) {
    throw new ApiError(
      response.status === 404
        ? 'That task no longer exists.'
        : failureMessage(response.status, error, "Couldn't delete the task."),
      response.status,
    );
  }
}

/** PATCH /tasks/:id: change any of name, description, dates, progress, priority and color. */
export async function updateTask(id: string, body: UpdateTaskDto): Promise<Written<Task>> {
  const { data, error, response } = await request(() =>
    api.PATCH('/tasks/{id}', { params: { path: { id } }, body }),
  );
  if (data === undefined) {
    throw new ApiError(
      response.status === 404
        ? 'That task no longer exists.'
        : failureMessage(response.status, error, "Couldn't save the task."),
      response.status,
    );
  }
  return data as Written<Task>;
}

/** PATCH /tasks/:id/parent: move a task under a group, or pass null to make it top-level. */
/**
 * PATCH /tasks/:id/move: put the task at `index` among the tasks of `parentId` (null: the top
 * level). The server numbers that level again, and fits the groups when the parent changed.
 */
export async function moveTask(
  id: string,
  parentId: string | null,
  index: number,
): Promise<Written<Task>> {
  const { data, error, response } = await request(() =>
    api.PATCH('/tasks/{id}/move', { params: { path: { id } }, body: { parentId, index } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't move the task."),
      response.status,
    );
  }
  return data as Written<Task>;
}

/** PATCH /tasks/:id/type. A group with tasks in it cannot become a task (400 says so). */
export async function changeTaskType(
  id: string,
  type: 'task' | 'milestone' | 'group',
): Promise<Written<Task>> {
  const { data, error, response } = await request(() =>
    api.PATCH('/tasks/{id}/type', { params: { path: { id } }, body: { type } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't change the task's type."),
      response.status,
    );
  }
  return data as Written<Task>;
}

export async function setTaskParent(id: string, parentId: string | null): Promise<Written<Task>> {
  const { data, error, response } = await request(() =>
    api.PATCH('/tasks/{id}/parent', { params: { path: { id } }, body: { parentId } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't move the task."),
      response.status,
    );
  }
  return data as Written<Task>;
}
