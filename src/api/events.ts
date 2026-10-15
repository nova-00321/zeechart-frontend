import { api } from './client';
import { ApiError, failureMessage, request } from './errors';
import type { CreateEventDto, ProjectEvent, UpdateEventDto, Written } from './types';

/** GET /events?projectId=: the project's events, the earliest first. */
export async function listEvents(projectId: string): Promise<ProjectEvent[]> {
  const { data, error, response } = await request(() =>
    api.GET('/events', { params: { query: { projectId } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load the events."),
      response.status,
    );
  }
  return data;
}

/** POST /events. A 400 says why (an end date before the start date, for example). */
export async function createEvent(body: CreateEventDto): Promise<Written<ProjectEvent>> {
  const { data, error, response } = await request(() => api.POST('/events', { body }));
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't add the event."),
      response.status,
    );
  }
  return data as Written<ProjectEvent>;
}

/** PATCH /events/:id: change any of name, color and dates. */
export async function updateEvent(
  id: string,
  body: UpdateEventDto,
): Promise<Written<ProjectEvent>> {
  const { data, error, response } = await request(() =>
    api.PATCH('/events/{id}', { params: { path: { id } }, body }),
  );
  if (data === undefined) {
    throw new ApiError(
      response.status === 404
        ? 'That event no longer exists.'
        : failureMessage(response.status, error, "Couldn't save the event."),
      response.status,
    );
  }
  return data as Written<ProjectEvent>;
}

/** DELETE /events/:id. An event that is already gone counts as deleted. */
export async function deleteEvent(id: string): Promise<void> {
  const { error, response } = await request(() =>
    api.DELETE('/events/{id}', { params: { path: { id } } }),
  );
  if (!response.ok && response.status !== 404) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't delete the event."),
      response.status,
    );
  }
}
