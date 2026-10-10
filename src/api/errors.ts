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

export async function request<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof TypeError) {
      throw new ApiError("Can't reach the server. Check that the backend is running.");
    }
    throw error;
  }
}
