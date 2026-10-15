import { api } from './client';
import { ApiError, failureMessage, request } from './errors';
import type { CreateDependencyDto, Dependency, UpdateDependencyDto, Written } from './types';

/** GET /dependencies?projectId=: every link between the project's tasks. */
export async function listDependencies(projectId: string): Promise<Dependency[]> {
  const { data, error, response } = await request(() =>
    api.GET('/dependencies', { params: { query: { projectId } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load the links between tasks."),
      response.status,
    );
  }
  return data as Dependency[];
}

/** POST /dependencies. A 400 says why (a loop, a duplicate, a group, another project). */
export async function createDependency(body: CreateDependencyDto): Promise<Written<Dependency>> {
  const { data, error, response } = await request(() => api.POST('/dependencies', { body }));
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't link the tasks."),
      response.status,
    );
  }
  return data as Written<Dependency>;
}

/** PATCH /dependencies/:id: change the type and/or the lag. */
export async function updateDependency(
  id: string,
  body: UpdateDependencyDto,
): Promise<Written<Dependency>> {
  const { data, error, response } = await request(() =>
    api.PATCH('/dependencies/{id}', { params: { path: { id } }, body }),
  );
  if (data === undefined) {
    throw new ApiError(
      response.status === 404
        ? 'That link no longer exists.'
        : failureMessage(response.status, error, "Couldn't change the link."),
      response.status,
    );
  }
  return data as Written<Dependency>;
}

/** DELETE /dependencies/:id. */
export async function deleteDependency(id: string): Promise<void> {
  const { error, response } = await request(() =>
    api.DELETE('/dependencies/{id}', { params: { path: { id } } }),
  );
  if (!response.ok && response.status !== 404) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't remove the link."),
      response.status,
    );
  }
}
