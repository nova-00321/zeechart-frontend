import { vi } from 'vitest';

// Shared by the tests. Not part of the app (only *.spec files import it).

/** localStorage for tests in Node, which has none (api/session.ts reads the token from it). */
export const memoryStorage = (items: Record<string, string> = {}) => ({
  getItem: (key: string) => items[key] ?? null,
  setItem: (key: string, value: string) => void (items[key] = value),
  removeItem: (key: string) => void delete items[key],
});

/** A JSON answer, as the API sends it. */
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** Every request the app sent, as the test's `fetch` received it. */
export interface Sent {
  method: string;
  path: string;
  ifMatch: string | null;
  authorization: string | null;
  clientId: string | null;
  body: unknown;
}

/**
 * Replaces `fetch` with `answer` and records every request. Call it before the app's API client is
 * loaded: openapi-fetch keeps the `fetch` it finds when the client is made.
 */
export function answerRequests(answer: (sent: Sent) => Response | Promise<Response>) {
  const sent: Sent[] = [];
  vi.stubGlobal('fetch', async (input: Request) => {
    const text = await input.clone().text();
    const request: Sent = {
      method: input.method,
      path: new URL(input.url).pathname + new URL(input.url).search,
      ifMatch: input.headers.get('If-Match'),
      authorization: input.headers.get('Authorization'),
      clientId: input.headers.get('X-Client-Id'),
      body: text ? (JSON.parse(text) as unknown) : undefined,
    };
    sent.push(request);
    return answer(request);
  });
  return sent;
}
