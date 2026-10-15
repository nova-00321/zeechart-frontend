import { api } from './client';
import { call, callNoContent, theirs, type ByStatus } from './errors';
import type { CreateProjectDto, Project } from './types';

const GONE = { 404: 'That project no longer exists.' } satisfies ByStatus;

/** GET /projects: every project, newest first (archived ones included). */
export const listProjects = (): Promise<Project[]> =>
  call(() => api.GET('/projects'), "Couldn't load projects.");

/** POST /projects. A name is unique among your projects, so a duplicate comes back as 409. */
export const createProject = (body: CreateProjectDto): Promise<Project> =>
  call(() => api.POST('/projects', { body }), "Couldn't create the project.", {
    409: 'You already have a project with this name.',
  });

/**
 * PATCH /projects/:id with a new name (owners only). A name is unique among the projects each owner
 * owns: a taken one comes back as 409 with the server's reason. A save someone else's change
 * overtook is a ConflictError (the conflict dialog shows it).
 */
export const renameProject = (id: string, name: string): Promise<Project> =>
  call(
    () => api.PATCH('/projects/{id}', { params: { path: { id } }, body: { name } }),
    "Couldn't rename the project.",
    { ...GONE, 409: theirs('You already have a project with this name') },
  );

/**
 * PATCH /projects/:id with `archived` (owners): an archived project is read-only for editors until
 * it is reopened. The one way to archive and reopen (backend #57 removed /archive and /reopen).
 */
const setArchived = (id: string, archived: boolean, fallback: string): Promise<Project> =>
  call(
    () => api.PATCH('/projects/{id}', { params: { path: { id } }, body: { archived } }),
    fallback,
    GONE,
  );

/** Hides the project from active work; reversible with reopenProject. */
export const archiveProject = (id: string) =>
  setArchived(id, true, "Couldn't archive the project.");

export const reopenProject = (id: string) => setArchived(id, false, "Couldn't reopen the project.");

/** DELETE /projects/:id. Permanent. No body in the answer (204), so success is `response.ok`. */
export const deleteProject = (id: string) =>
  callNoContent(
    () => api.DELETE('/projects/{id}', { params: { path: { id } } }),
    "Couldn't delete the project.",
    { byStatus: GONE },
  );
