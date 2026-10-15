import { api } from './client';
import { ApiError, failureMessage, messageFromBody, request } from './errors';
import type { CreateProjectDto, Project } from './types';

/** GET /projects: every project, newest first (archived ones included). */
export async function listProjects(): Promise<Project[]> {
  const { data, error, response } = await request(() => api.GET('/projects'));
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load projects."),
      response.status,
    );
  }
  return data;
}

/** POST /projects. A name is unique among your projects, so a duplicate comes back as 409. */
export async function createProject(body: CreateProjectDto): Promise<Project> {
  const { data, error, response } = await request(() => api.POST('/projects', { body }));
  if (data === undefined) {
    const message =
      response.status === 409
        ? 'You already have a project with this name.'
        : failureMessage(response.status, error, "Couldn't create the project.");
    throw new ApiError(message, response.status);
  }
  return data;
}

/**
 * PATCH /projects/:id with a new name (owners only). A name is unique among the projects each owner
 * owns: a taken one comes back as 409 with the server's reason. A save someone else's change
 * overtook is a ConflictError (the conflict dialog shows it).
 */
export async function renameProject(id: string, name: string): Promise<Project> {
  const { data, error, response } = await request(() =>
    api.PATCH('/projects/{id}', { params: { path: { id } }, body: { name } }),
  );
  if (data === undefined) {
    if (response.status === 409) {
      throw new ApiError(
        messageFromBody(error) ?? 'You already have a project with this name',
        409,
      );
    }
    throw projectFailure(response.status, error, "Couldn't rename the project.");
  }
  return data;
}

/**
 * PATCH /projects/:id with `archived` (owners): an archived project is read-only for editors until
 * it is reopened. The one way to archive and reopen (backend #57 removed /archive and /reopen).
 */
async function setArchived(id: string, archived: boolean, fallback: string): Promise<Project> {
  const { data, error, response } = await request(() =>
    api.PATCH('/projects/{id}', { params: { path: { id } }, body: { archived } }),
  );
  if (data === undefined) throw projectFailure(response.status, error, fallback);
  return data;
}

/** Hides the project from active work; reversible with reopenProject. */
export const archiveProject = (id: string) =>
  setArchived(id, true, "Couldn't archive the project.");

export const reopenProject = (id: string) => setArchived(id, false, "Couldn't reopen the project.");

/** DELETE /projects/:id. Permanent. No body in the answer (204), so success is `response.ok`. */
export async function deleteProject(id: string): Promise<void> {
  const { error, response } = await request(() =>
    api.DELETE('/projects/{id}', { params: { path: { id } } }),
  );
  if (!response.ok) throw projectFailure(response.status, error, "Couldn't delete the project.");
}

function projectFailure(status: number, body: unknown, fallback: string): ApiError {
  const message =
    status === 404 ? 'That project no longer exists.' : failureMessage(status, body, fallback);
  return new ApiError(message, status);
}
