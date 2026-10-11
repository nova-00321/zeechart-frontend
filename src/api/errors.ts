// Every request learns and sends row versions (conflict checks, see row-versions.ts).
import './row-versions';
export class ApiError extends Error {
  status: number | undefined;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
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

export async function request<T>(call: () => Promise<T>): Promise<T> {
  let result: T;
  try {
    result = await call();
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError("Can't reach the server. Check that the backend is running.");
    }
    throw error;
  }
  const { response, error } = (result ?? {}) as { response?: Response; error?: unknown };
  const body = error as { message?: unknown; details?: { conflict?: unknown } } | undefined;
  if (response?.status === 409 && body?.details?.conflict === true) {
    throw new ConflictError(typeof body.message === 'string' ? body.message : 'Changed meanwhile');
  }
  return result;
}
