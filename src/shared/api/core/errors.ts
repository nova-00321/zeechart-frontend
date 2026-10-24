import { noteAnswer } from './row-versions';

export const DEFAULT_MESSAGE = 'Something went wrong. Try again.';

export class ApiError extends Error {
  status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** What an error says to the user: an ApiError's own text, which the API layer already wrote. */
export function messageOf(error: unknown, fallback = DEFAULT_MESSAGE): string {
  // Anything else is a bug: log it, and show the fallback, not its technical message.
  if (error instanceof ApiError) return error.message;
  console.error(error);
  return fallback;
}

export function messageFromBody(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('message' in body)) return undefined;
  const { message } = body;
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) {
    return message.filter((item): item is string => typeof item === 'string').join('. ');
  }
  return undefined;
}

export function failureMessage(status: number, body: unknown, fallback: string): string {
  // The server's own words: what was wrong (400), or what your role doesn't allow (403).
  if (status === 400 || status === 403) return messageFromBody(body) ?? fallback;
  if (status >= 500) return 'The server ran into a problem. Try again in a moment.';
  return fallback;
}

/**
 * A save refused because someone else changed the same thing meanwhile (409, backend #21). The
 * conflict dialog tells the user and offers to save it anyway (api/row-versions.ts), so the screen
 * that made the save shows nothing more for it.
 */
export class ConflictError extends ApiError {
  constructor(message: string) {
    super(message, 409);
    this.name = 'ConflictError';
  }
}

/** In `byStatus`: the server's own message for that status, else `orElse` (else the fallback). */
export const theirs = (orElse?: string) => ({ theirs: true as const, orElse });
/** In `byStatus`: the server's own message for that status, else the call's fallback. */
export const THEIRS = theirs();

/**
 * What a status says instead of the usual (failureMessage): a fixed text (`'That task no longer
 * exists.'`), or the server's words (THEIRS: a 409 that says why, for example).
 */
export type ByStatus = Partial<Record<number, string | ReturnType<typeof theirs>>>;

/** An openapi-fetch answer: `data` when it worked, `error` (the body) when it didn't. */
interface Answer<D> {
  data?: D;
  error?: unknown;
  response: Response;
}

function failureOf(response: Response, body: unknown, fallback: string, byStatus: ByStatus) {
  const special = byStatus[response.status];
  const message =
    special === undefined
      ? failureMessage(response.status, body, fallback)
      : typeof special === 'string'
        ? special
        : (messageFromBody(body) ?? special.orElse ?? fallback);
  return new ApiError(message, response.status);
}

/**
 * Runs one API call (through `request`: no server, a conflict) and answers its data, or throws an
 * ApiError with `fallback`, the server's reason (400, 403) or what `byStatus` says for the status.
 */
export async function call<D>(
  run: () => Promise<Answer<D>>,
  fallback: string,
  byStatus: ByStatus = {},
): Promise<D> {
  const { data, error, response } = await request(run);
  if (data === undefined) throw failureOf(response, error, fallback, byStatus);
  return data;
}

/**
 * call() for an answer with no body (a delete: 204): done when the answer is ok, or its status is
 * in `alsoDone` (404 for a row that is already gone, where that counts as deleted).
 */
export async function callNoContent(
  run: () => Promise<Answer<unknown>>,
  fallback: string,
  { byStatus = {}, alsoDone = [] }: { byStatus?: ByStatus; alsoDone?: readonly number[] } = {},
): Promise<void> {
  const { error, response } = await request(run);
  if (!response.ok && !alsoDone.includes(response.status)) {
    throw failureOf(response, error, fallback, byStatus);
  }
}

/**
 * What fetch itself rejects with when the server can't be reached, per browser: Chrome and Edge,
 * Firefox, Safari, and Node (the tests). Any other TypeError is a bug, and is thrown as it is.
 */
const NETWORK_FAILURE =
  /^(Failed to fetch|NetworkError when attempting to fetch resource\.|Load failed|fetch failed)$/;

/** Whether an error is fetch failing to reach the server (not a bug that threw a TypeError). */
export const isNetworkFailure = (error: unknown) =>
  error instanceof TypeError && NETWORK_FAILURE.test(error.message);

/**
 * Runs one API call: the server unreachable is an ApiError saying so; the answer, once
 * openapi-fetch has parsed it, is read for the row versions and conflicts it carries
 * (row-versions.ts: no second parse, #76); a refused save is a ConflictError.
 */
export async function request<T>(call: () => Promise<T>): Promise<T> {
  let result: T;
  try {
    result = await call();
  } catch (error) {
    if (isNetworkFailure(error)) {
      throw new ApiError("Can't reach the server. Check that the backend is running.");
    }
    throw error;
  }
  const { response, error } = (result ?? {}) as { response?: Response; error?: unknown };
  if (response) noteAnswer({ ...(result as { data?: unknown }), error, response });
  const body = error as { message?: unknown; details?: { conflict?: unknown } } | undefined;
  if (response?.status === 409 && body?.details?.conflict === true) {
    throw new ConflictError(typeof body.message === 'string' ? body.message : 'Changed meanwhile');
  }
  return result;
}
