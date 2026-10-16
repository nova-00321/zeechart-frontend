import { api } from './client';
import { call, THEIRS } from './errors';
import type { UndoState, UndoStep } from './types';

/** GET /projects/:id/undo-state: what Undo and Redo would do now (null: nothing). */
export const getUndoState = (projectId: string): Promise<UndoState> =>
  call(
    () => api.GET('/projects/{id}/undo-state', { params: { path: { id: projectId } } }),
    "Couldn't load undo.",
  );

/**
 * POST /projects/:id/undo or /redo: your last change undone, or your last undo redone. 409 (with
 * the reason) when there is none, or when someone changed it since.
 */
export const step = (projectId: string, direction: 'undo' | 'redo'): Promise<UndoStep> =>
  call(
    () =>
      direction === 'undo'
        ? api.POST('/projects/{id}/undo', { params: { path: { id: projectId } } })
        : api.POST('/projects/{id}/redo', { params: { path: { id: projectId } } }),
    direction === 'undo' ? "Couldn't undo." : "Couldn't redo.",
    { 409: THEIRS },
  );
