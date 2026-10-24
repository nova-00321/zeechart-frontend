import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { json, memoryStorage, answerRequests, type Sent } from '../test/helpers';
import { useMessageStore } from '../store/message-store';
import type { send as Send } from '.';
import { ROUTES } from './routes';
import type { ApiError as ApiErrorType } from './core/errors';

// send(verb, route, …) makes the request for a route, say what failed in the
// words listed for that route (api/messages.ts), and keep every failure in the message store.

let send: typeof Send;
let sent: Sent[];
let answer: () => Response;

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage());
  sent = answerRequests(() => answer());
  ({ send } = await import('.'));
});

beforeEach(() => {
  sent.length = 0;
  useMessageStore.getState().clear();
});

const failure = (call: Promise<unknown>) =>
  call.then(
    () => undefined,
    (error: ApiErrorType) => error,
  );

describe('a call', () => {
  it('sends the verb to the route, with its params and body', async () => {
    answer = () => json({ id: 't1' });
    await send('patch', ROUTES.tasks.byId, { params: { path: { id: 't1' } }, body: { name: 'N' } });
    expect(sent[0]).toMatchObject({ method: 'PATCH', path: '/tasks/t1', body: { name: 'N' } });
  });

  it('answers the data', async () => {
    answer = () => json([{ id: 'p1' }]);
    await expect(send('get', ROUTES.projects.root)).resolves.toEqual([{ id: 'p1' }]);
  });
});

describe('a failed call', () => {
  it("says what the route's status says, else the route's words", async () => {
    answer = () => json({}, 401);
    const wrong = await failure(
      send('post', ROUTES.auth.signIn, { body: { email: 'a', password: 'b' } }),
    );
    expect(wrong?.message).toBe('The email or password is incorrect.');
    expect(wrong?.status).toBe(401);

    answer = () => json({}, 404);
    const missing = await failure(
      send('get', ROUTES.tasks.root, { params: { query: { projectId: 'p' } } }),
    );
    expect(missing?.message).toBe("Couldn't load the tasks.");
  });

  it("takes the call's own words over the route's", async () => {
    answer = () => json({}, 404);
    const error = await failure(
      send('patch', ROUTES.projects.byId, {
        params: { path: { id: 'p' } },
        body: { archived: true },
        fallback: "Couldn't archive the project.",
        byStatus: { 404: "Couldn't archive the project." },
      }),
    );
    expect(error?.message).toBe("Couldn't archive the project.");
  });

  it('is kept in the message store with its route and status', async () => {
    answer = () => json({}, 500);
    await failure(send('get', ROUTES.projects.root));
    expect(useMessageStore.getState().messages).toMatchObject([
      {
        level: 'error',
        text: 'The server ran into a problem. Try again in a moment.',
        path: ROUTES.projects.root,
        status: 500,
      },
    ]);
  });

  it('keeps a save someone else overtook as a warning', async () => {
    answer = () => json({ message: 'Changed meanwhile', details: { conflict: true } }, 409);
    await failure(
      send('patch', ROUTES.tasks.byId, { params: { path: { id: 't1' } }, body: { name: 'N' } }),
    );
    expect(useMessageStore.getState().messages.at(-1)).toMatchObject({ level: 'warning' });
  });
});

describe('a delete', () => {
  it('is done when the answer is ok', async () => {
    answer = () => new Response(null, { status: 204 });
    await expect(
      send('delete', ROUTES.tasks.byId, { params: { path: { id: 't1' } } }),
    ).resolves.toBeUndefined();
  });

  it('counts a row that is already gone as deleted, where the route says so', async () => {
    answer = () => json({}, 404);
    await expect(
      send('delete', ROUTES.events.byId, { params: { path: { id: 'e1' } } }),
    ).resolves.toBeUndefined();
    const task = await failure(
      send('delete', ROUTES.tasks.byId, { params: { path: { id: 't1' } } }),
    );
    expect(task?.message).toBe('That task no longer exists.');
  });
});
