import { api } from './client';
import { call, callNoContent } from './errors';
import type { CreateEventDto, ProjectEvent, UpdateEventDto, Written } from './types';

/** GET /events?projectId=: the project's events, the earliest first. */
export const listEvents = (projectId: string): Promise<ProjectEvent[]> =>
  call(() => api.GET('/events', { params: { query: { projectId } } }), "Couldn't load the events.");

/** POST /events. A 400 says why (an end date before the start date, for example). */
export const createEvent = (body: CreateEventDto) =>
  call(() => api.POST('/events', { body }), "Couldn't add the event.") as Promise<
    Written<ProjectEvent>
  >;

/** PATCH /events/:id: change any of name, color and dates. */
export const updateEvent = (id: string, body: UpdateEventDto) =>
  call(
    () => api.PATCH('/events/{id}', { params: { path: { id } }, body }),
    "Couldn't save the event.",
    { 404: 'That event no longer exists.' },
  ) as Promise<Written<ProjectEvent>>;

/** DELETE /events/:id. An event that is already gone counts as deleted. */
export const deleteEvent = (id: string) =>
  callNoContent(
    () => api.DELETE('/events/{id}', { params: { path: { id } } }),
    "Couldn't delete the event.",
    { alsoDone: [404] },
  );
