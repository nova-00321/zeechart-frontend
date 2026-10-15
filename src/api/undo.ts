import { api } from './client';
import { ApiError, failureMessage, messageFromBody, request } from './errors';
import type { UndoState, UndoStep } from './types';

/** GET /projects/:id/undo-state: what Undo and Redo would do now (null: nothing). */
export async function getUndoState(projectId: string): Promise<UndoState> {
  const { data, error, response } = await request(() =>
    api.GET('/projects/{id}/undo-state', { params: { path: { id: projectId } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load undo."),
      response.status,
    );
  }
  return data;
}

/**
 * POST /projects/:id/undo or /redo: your last change undone, or your last undo redone. 409 (with
 * the reason) when there is none, or when someone changed it since.
 */
export async function step(projectId: string, direction: 'undo' | 'redo'): Promise<UndoStep> {
  const { data, error, response } = await request(() =>
    direction === 'undo'
      ? api.POST('/projects/{id}/undo', { params: { path: { id: projectId } } })
      : api.POST('/projects/{id}/redo', { params: { path: { id: projectId } } }),
  );
  if (data === undefined) {
    const fallback = direction === 'undo' ? "Couldn't undo." : "Couldn't redo.";
    const message =
      response.status === 409
        ? (messageFromBody(error) ?? fallback)
        : failureMessage(response.status, error, fallback);
    throw new ApiError(message, response.status);
  }
  return data;
}
