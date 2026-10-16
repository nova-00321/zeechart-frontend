import type { Middleware } from 'openapi-fetch';
import { api, API_BASE_URL } from './base-client';
import { callNoContent, ConflictError } from './errors';

// Conflict checks (backend #21, docs/conflicts.md). Every project, task, event and link has a
// version: how many changes it has had. A save says which version it was made from (If-Match), and
// the server refuses it (409) when someone else changed the same fields since, instead of quietly
// writing over their change.
//
// Done here, for every request, so no screen has to remember: each answer that carries rows is
// read for their versions, and each save of one row (PATCH / DELETE /tasks, /events, /dependencies,
// /projects/:id…) is sent with the version last seen for it. A dialog that was opened on an older
// copy says so with withBaseVersions (its edit is based on what it showed, not on what came in
// meanwhile). A refused save becomes a ConflictError, which the conflict dialog shows (Keep theirs
// / Use mine; see features/revisions/ConflictDialog.tsx).

/** The version last seen of each row (by id). */
const seen = new Map<string, number>();
/** Versions a running edit is based on, over what was seen since (see withBaseVersions). */
const based = new Map<string, number>();

/** The version last seen of a row, if any. */
export const versionOf = (id: string) => seen.get(id);

/** Forgets every version known (signed out: the next account starts from what it loads). */
export function forgetVersions() {
  seen.clear();
  based.clear();
}

/**
 * Runs an edit made from an older copy of some rows (a dialog opened a while ago): its saves are
 * sent with those versions, so a change someone made since to the same fields is caught.
 */
export async function withBaseVersions<T>(
  versions: Record<string, number | undefined>,
  edit: () => Promise<T>,
): Promise<T> {
  const set = Object.entries(versions).filter(
    (entry): entry is [string, number] => typeof entry[1] === 'number',
  );
  set.forEach(([id, version]) => based.set(id, version));
  try {
    return await edit();
  } finally {
    set.forEach(([id, version]) => {
      if (based.get(id) === version) based.delete(id);
    });
  }
}

/** The row a save is about: `/tasks/<id>`, `/events/<id>/…`, `/projects/<id>`, … */
const ROW = /\/(tasks|events|dependencies|projects)\/([0-9a-f-]{36})(?:\/(move|type))?$/i;

/** Remembers the version of every row in an answer (a row, or a list of rows). */
function remember(body: unknown) {
  for (const row of Array.isArray(body) ? body : [body]) {
    const item = row as { id?: unknown; version?: unknown; changes?: unknown } | null;
    if (item && typeof item.id === 'string' && typeof item.version === 'number') {
      seen.set(item.id, item.version);
    }
    // A write's answer also carries the other rows it changed (backend #75).
    if (item && !Array.isArray(body)) rememberChanges(item.changes);
  }
}

/**
 * Remembers the versions of the rows a write changed (its answer's `changes`, or a live message's):
 * the next save of one of them is made from that version. Only ever upward: a message that comes
 * late can't make a newer version look older.
 */
export function rememberChanges(changes: unknown) {
  if (!changes || typeof changes !== 'object') return;
  const kinds = changes as Record<string, { upsert?: unknown } | undefined>;
  for (const rows of [kinds.tasks?.upsert, kinds.dependencies?.upsert, kinds.events?.upsert]) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows as { id?: unknown; version?: unknown }[]) {
      if (typeof row?.id !== 'string' || typeof row.version !== 'number') continue;
      if (row.version >= (seen.get(row.id) ?? 0)) seen.set(row.id, row.version);
    }
  }
  const project = (changes as { project?: { id?: unknown; version?: unknown } }).project;
  if (typeof project?.id === 'string' && typeof project.version === 'number') {
    if (project.version >= (seen.get(project.id) ?? 0)) seen.set(project.id, project.version);
  }
}

/** What the server says about a refused save (docs/conflicts.md). */
export interface ConflictDetails {
  conflict: true;
  fields: string[];
  changedBy: { id: string; name: string } | null;
  current: Record<string, unknown> | null;
  version: number | null;
}

/** A save refused because someone else changed the same thing meanwhile. */
export interface Conflict {
  message: string;
  details: ConflictDetails;
  /**
   * Sends the same save again over what is there now ("Use mine"), through the API client like any
   * request (#73). Resolves `saved`; `conflict` when someone changed it again meanwhile (that
   * conflict reaches onConflict like any other, so the dialog shows it); or `failed` (gone, no
   * server, the session ended...).
   */
  retry: () => Promise<RetryResult>;
}

export type RetryResult = 'saved' | 'conflict' | 'failed';

const conflictListeners = new Set<(conflict: Conflict) => void>();
/** Told of every refused save (the conflict dialog listens). Returns the function that stops it. */
export function onConflict(listener: (conflict: Conflict) => void): () => void {
  conflictListeners.add(listener);
  return () => conflictListeners.delete(listener);
}

/** Saves of one row, kept until their answer, to send again on "Use mine". */
const copies = new WeakMap<Request, Request>();
/** The request each answer is to (noteAnswer only has the answer). */
const requestOf = new WeakMap<Response, Request>();

/**
 * A save sent again through the API client, over `version`: every middleware runs as for the
 * first one (this tab's id, the token as it is now, the save counted as in flight, a 401 ending
 * the session, the versions it answers remembered, a new conflict told).
 */
async function sendAgain(copy: Request, version: number | null): Promise<RetryResult> {
  const url = copy.url.startsWith(API_BASE_URL) ? copy.url.slice(API_BASE_URL.length) : copy.url;
  const text = await copy.clone().text();
  const method = copy.method.toLowerCase() as 'patch' | 'delete';
  try {
    // Like any call (callNoContent: its answer is read for versions, a new conflict is told). The
    // path is the one the first save went to (a row's own), so not one of the typed paths.
    await callNoContent(
      () =>
        api.request(
          method,
          url as never,
          {
            body: text ? (JSON.parse(text) as unknown) : undefined,
            headers: version === null ? {} : { 'If-Match': String(version) },
          } as never,
        ),
      "Couldn't save your change.",
    );
    return 'saved';
  } catch (error) {
    return error instanceof ConflictError ? 'conflict' : 'failed';
  }
}

/**
 * The version a save of one row is made from (If-Match), and a copy of the save for "Use mine".
 * Registered after the session's (client.ts), so the token is already on the request. It only
 * notes which request an answer is to: the answer is read once, parsed, in noteAnswer().
 */
export const rowVersionsMiddleware: Middleware = {
  onRequest({ request }) {
    if (request.method !== 'PATCH' && request.method !== 'DELETE') return;
    const id = ROW.exec(new URL(request.url).pathname)?.[2];
    if (!id) return;
    const version = based.get(id) ?? seen.get(id);
    if (version !== undefined && !request.headers.has('If-Match')) {
      request.headers.set('If-Match', String(version));
    }
    copies.set(request, request.clone());
    return request;
  },
  onResponse({ request, response }) {
    requestOf.set(response, request);
  },
};

/**
 * Reads an answer openapi-fetch has parsed (request() calls it for every call): the versions of
 * the rows it carries are remembered; a save refused because someone else changed the same thing
 * is told to the conflict dialog (onConflict), with what it takes to send it again.
 */
export function noteAnswer({
  data,
  error: body,
  response,
}: {
  data?: unknown;
  error?: unknown;
  response: Response;
}) {
  if (response.ok) {
    remember(data);
    return;
  }
  const request = requestOf.get(response);
  const error = body as { message?: unknown; details?: ConflictDetails } | undefined;
  if (!request || response.status !== 409 || !error?.details?.conflict) return;
  const { details } = error;
  const id = ROW.exec(new URL(request.url).pathname)?.[2];
  if (id && typeof details.version === 'number') seen.set(id, details.version);
  const copy = copies.get(request);
  const conflict: Conflict = {
    message: typeof error.message === 'string' ? error.message : 'Someone changed this meanwhile',
    details,
    retry: () =>
      copy
        ? sendAgain(copy, typeof details.version === 'number' ? details.version : null)
        : Promise.resolve('failed'),
  };
  conflictListeners.forEach((listener) => listener(conflict));
}
