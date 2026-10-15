import { api } from './client';
import { call } from './errors';
import type { Project, RestoreVersionResult, Version, VersionSummary } from './types';

/** GET /projects/:id/versions: the project's versions, newest first (without their contents). */
export const listVersions = (projectId: string): Promise<VersionSummary[]> =>
  call(
    () => api.GET('/projects/{id}/versions', { params: { path: { id: projectId } } }),
    "Couldn't load the versions.",
  );

/** GET /versions/:id: one version with what is in it (to look at). */
export const getVersion = (id: string): Promise<Version> =>
  call(
    () => api.GET('/versions/{id}', { params: { path: { id } } }),
    "Couldn't load that version.",
  );

/** POST /projects/:id/versions: "Save a version now". */
export const saveVersion = (projectId: string): Promise<Version> =>
  call(
    () => api.POST('/projects/{id}/versions', { params: { path: { id: projectId } } }),
    "Couldn't save a version.",
  );

/** PATCH /versions/:id: star it, or take the star off. */
export const starVersion = (id: string, starred: boolean): Promise<Version> =>
  call(
    () => api.PATCH('/versions/{id}', { params: { path: { id } }, body: { starred } }),
    "Couldn't change the star.",
  );

/**
 * POST /versions/:id/restore: the whole project back as it was in that version. The state it
 * replaces is kept as a version first (`savedAs`), so it can be undone.
 */
export const restoreVersion = (id: string): Promise<RestoreVersionResult> =>
  call(
    () => api.POST('/versions/{id}/restore', { params: { path: { id } } }),
    "Couldn't restore that version.",
  );

/** POST /versions/:id/copy: a new project of yours made from the version ("<name> (v3)"). */
export const copyVersion = (id: string): Promise<Project> =>
  call(
    () => api.POST('/versions/{id}/copy', { params: { path: { id } } }),
    "Couldn't make a project from that version.",
  );
