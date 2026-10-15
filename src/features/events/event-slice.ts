import type { StateCreator } from 'zustand';
import { savesInFlight, savesStarted } from '../../api/client';
import * as eventsApi from '../../api/events';
import { ApiError } from '../../api/errors';
import type { CreateEventDto, ProjectEvent, RowChanges, UpdateEventDto } from '../../api/types';
import { loadOrder } from '../../store/load-order';
import { applyRows, noteDeleted, splitWritten } from '../../store/row-changes';
import { toast } from '../../store/toast-store';

export interface EventSlice {
  /** The events of `eventsProjectId`, the earliest first. */
  events: ProjectEvent[];
  /** Which project `events` belongs to; null when no project is selected. */
  eventsProjectId: string | null;
  /** Loading them failed (the Events row offers to try again; a toast does not last). */
  eventsFailed: boolean;
  fetchEvents: (projectId: string) => Promise<void>;
  /**
   * Load the shown project's events again, quietly (another tab changed them, see live-sync).
   * Resolves false when the answer was dropped because a save of this tab was out or began while
   * it loaded (it could be older than that save); the caller may try again later.
   */
  refreshEvents: () => Promise<boolean>;
  /** Forget the events, for when no project is selected. */
  clearEvents: () => void;
  /**
   * Put the events a write changed into the list (backend #75: a write's answer, or a live
   * message), instead of loading them all again. Only for the project on screen. Resolves false
   * when there were none to put (load again then).
   */
  applyEventChanges: (projectId: string, changes: RowChanges | undefined) => boolean;
  /** Each of these resolves true when it worked; a failure is reported with a toast. */
  createEvent: (input: CreateEventDto) => Promise<boolean>;
  updateEvent: (id: string, patch: UpdateEventDto) => Promise<boolean>;
  deleteEvent: (id: string) => Promise<boolean>;
}

/** User-facing text for an error. Anything that isn't an ApiError is a bug: log it, show the fallback. */
function messageOf(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  console.error(error);
  return fallback;
}

const byStart = (a: ProjectEvent, b: ProjectEvent) =>
  a.startDate.localeCompare(b.startDate) || a.createdAt.localeCompare(b.createdAt);

/** Two copies of an event that show the same (an answer differs only in when it was saved). */
const sameEvent = (a: ProjectEvent, b: ProjectEvent) =>
  a.id === b.id &&
  a.name === b.name &&
  a.color === b.color &&
  a.startDate.slice(0, 10) === b.startDate.slice(0, 10) &&
  a.endDate.slice(0, 10) === b.endDate.slice(0, 10);

// The loads of the event list (fetchEvents and refreshEvents alike): a late, older answer is dropped.
const eventLoads = loadOrder();

export const createEventSlice: StateCreator<EventSlice> = (set, get) => ({
  events: [],
  eventsProjectId: null,
  eventsFailed: false,

  fetchEvents: async (projectId) => {
    const load = eventLoads.start();
    // Switching project: drop the old project's events at once instead of showing them under the new one.
    set((state) => ({
      eventsProjectId: projectId,
      events: state.eventsProjectId === projectId ? state.events : [],
      eventsFailed: false,
    }));
    try {
      const events = await eventsApi.listEvents(projectId);
      // The user may have picked another project while this was loading: ignore the late answer.
      if (get().eventsProjectId !== projectId) return;
      // A newer load of it (A → B → A, or a refresh) already answered: this one is older.
      if (!eventLoads.show(load)) return;
      set({ events });
    } catch (error) {
      if (get().eventsProjectId !== projectId || eventLoads.outdated(load)) return;
      set({ eventsFailed: true });
      toast.error("Couldn't load the events", {
        description: messageOf(error, 'Something went wrong. Try again.'),
        // Only while that project is still the one on screen: the toast outlives a project switch.
        action: {
          label: 'Retry',
          onClick: () => {
            if (get().eventsProjectId === projectId) void get().fetchEvents(projectId);
          },
        },
      });
    }
  },

  refreshEvents: async () => {
    const projectId = get().eventsProjectId;
    if (!projectId) return true;
    if (savesInFlight()) return false;
    const savesAtStart = savesStarted();
    const load = eventLoads.start();
    try {
      const events = await eventsApi.listEvents(projectId);
      if (get().eventsProjectId !== projectId) return true;
      if (savesStarted() !== savesAtStart) return false;
      // A newer load already answered (a refresh, or opening the project again): this is older.
      if (!eventLoads.show(load)) return true;
      set({ events, eventsFailed: false });
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  },

  clearEvents: () => set({ events: [], eventsProjectId: null, eventsFailed: false }),

  applyEventChanges: (projectId, changes) => {
    if (!changes) return false;
    if (get().eventsProjectId !== projectId) return true;
    noteDeleted(changes.events?.delete ?? []);
    set((state) => {
      const events = applyRows(state.events, changes.events, { same: sameEvent, order: byStart });
      return events === state.events ? state : { events };
    });
    return true;
  },

  createEvent: async (input) => {
    try {
      const [event] = splitWritten(await eventsApi.createEvent(input));
      set((state) =>
        state.eventsProjectId === event.projectId
          ? { events: [...state.events, event].sort(byStart) }
          : state,
      );
      return true;
    } catch (error) {
      toast.error("Couldn't add the event", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },

  updateEvent: async (id, patch) => {
    try {
      const [saved] = splitWritten(await eventsApi.updateEvent(id, patch));
      set((state) => ({
        events: state.events.map((event) => (event.id === saved.id ? saved : event)).sort(byStart),
      }));
      return true;
    } catch (error) {
      toast.error("Couldn't save the event", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },

  deleteEvent: async (id) => {
    try {
      await eventsApi.deleteEvent(id);
      noteDeleted([id]);
      set((state) => ({ events: state.events.filter((event) => event.id !== id) }));
      return true;
    } catch (error) {
      toast.error("Couldn't delete the event", {
        description: messageOf(error, 'Something went wrong. Try again.'),
      });
      return false;
    }
  },
});
