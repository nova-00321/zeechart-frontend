import { api } from './client';
import { ApiError, failureMessage, request } from './errors';
import type { Project, RestoreVersionResult, Version, VersionSummary } from './types';

/** GET /projects/:id/versions: the project's versions, newest first (without their contents). */
export async function listVersions(projectId: string): Promise<VersionSummary[]> {
  const { data, error, response } = await request(() =>
    api.GET('/projects/{id}/versions', { params: { path: { id: projectId } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load the versions."),
      response.status,
    );
  }
  return data;
}

/** GET /versions/:id: one version with what is in it (to look at). */
export async function getVersion(id: string): Promise<Version> {
  const { data, error, response } = await request(() =>
    api.GET('/versions/{id}', { params: { path: { id } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load that version."),
      response.status,
    );
  }
  return data;
}

/** POST /projects/:id/versions: "Save a version now". */
export async function saveVersion(projectId: string): Promise<Version> {
  const { data, error, response } = await request(() =>
    api.POST('/projects/{id}/versions', { params: { path: { id: projectId } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't save a version."),
      response.status,
    );
  }
  return data;
}

/** PATCH /versions/:id: star it, or take the star off. */
export async function starVersion(id: string, starred: boolean): Promise<Version> {
  const { data, error, response } = await request(() =>
    api.PATCH('/versions/{id}', { params: { path: { id } }, body: { starred } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't change the star."),
      response.status,
    );
  }
  return data;
}

/**
 * POST /versions/:id/restore: the whole project back as it was in that version. The state it
 * replaces is kept as a version first (`savedAs`), so it can be undone.
 */
export async function restoreVersion(id: string): Promise<RestoreVersionResult> {
  const { data, error, response } = await request(() =>
    api.POST('/versions/{id}/restore', { params: { path: { id } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't restore that version."),
      response.status,
    );
  }
  return data;
}

/** POST /versions/:id/copy: a new project of yours made from the version ("<name> (v3)"). */
export async function copyVersion(id: string): Promise<Project> {
  const { data, error, response } = await request(() =>
    api.POST('/versions/{id}/copy', { params: { path: { id } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't make a project from that version."),
      response.status,
    );
  }
  return data;
}
