import createClient from 'openapi-fetch';
import type { paths } from './schema';

/** Where the API is (every request's URL starts with it). */
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

export const api = createClient<paths>({ baseUrl: API_BASE_URL });

/**
 * This tab's id, sent on every request (X-Client-Id) and on the live connection: the server does
 * not send a tab's own changes back to it (see features/live-sync/live-sync.ts, backend docs/realtime.md).
 */
export const CLIENT_ID = crypto.randomUUID();

// The saves (any request but a GET) this tab has started, and how many are still on their way.
// A reload that began before a save, or while one is out, may answer with what was there before
// it, and must not overwrite what the save is putting in place (see refreshTasks, live-sync).
let writesStarted = 0;
let writesInFlight = 0;
const writes = new WeakSet<Request>();
const writeDone = new Set<() => void>();

/** How many saves this tab has started so far (only ever goes up). */
export const savesStarted = () => writesStarted;
/** Whether a save of this tab is still waiting for its answer. */
export const savesInFlight = () => writesInFlight > 0;
/** Called each time a save has its answer (or failed). Returns the function that stops it. */
export const onSaveDone = (listener: () => void) => {
  writeDone.add(listener);
  return () => writeDone.delete(listener);
};

/** Resolves when this tab has no save out (now, or once the last one has its answer). */
export const savesDone = () =>
  new Promise<void>((resolve) => {
    if (writesInFlight === 0) return resolve();
    const stop = onSaveDone(() => {
      if (writesInFlight > 0) return;
      stop();
      resolve();
    });
  });

const finished = (request: Request) => {
  if (!writes.delete(request)) return;
  writesInFlight--;
  writeDone.forEach((listener) => listener());
};

api.use({
  onRequest({ request }) {
    request.headers.set('X-Client-Id', CLIENT_ID);
    if (request.method !== 'GET') {
      writes.add(request);
      writesStarted++;
      writesInFlight++;
    }
  },
  onResponse({ request }) {
    finished(request);
  },
  onError({ request }) {
    finished(request);
  },
});
