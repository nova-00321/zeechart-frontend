import { api } from './client';
import { call, callNoContent } from './errors';
import type { CreateDependencyDto, Dependency, UpdateDependencyDto, Written } from './types';

/** GET /dependencies?projectId=: every link between the project's tasks. */
export const listDependencies = (projectId: string) =>
  call(
    () => api.GET('/dependencies', { params: { query: { projectId } } }),
    "Couldn't load the links between tasks.",
  ) as Promise<Dependency[]>;

/** POST /dependencies. A 400 says why (a loop, a duplicate, a group, another project). */
export const createDependency = (body: CreateDependencyDto) =>
  call(() => api.POST('/dependencies', { body }), "Couldn't link the tasks.") as Promise<
    Written<Dependency>
  >;

/** PATCH /dependencies/:id: change the type and/or the lag. */
export const updateDependency = (id: string, body: UpdateDependencyDto) =>
  call(
    () => api.PATCH('/dependencies/{id}', { params: { path: { id } }, body }),
    "Couldn't change the link.",
    { 404: 'That link no longer exists.' },
  ) as Promise<Written<Dependency>>;

/** DELETE /dependencies/:id. A link that is already gone counts as removed. */
export const deleteDependency = (id: string) =>
  callNoContent(
    () => api.DELETE('/dependencies/{id}', { params: { path: { id } } }),
    "Couldn't remove the link.",
    { alsoDone: [404] },
  );
