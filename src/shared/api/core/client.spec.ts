import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Client from './client';
import { answerRequests, json, memoryStorage, type Sent } from '../../test/helpers';

// Every request says which tab sent it (the server doesn't send a tab its own changes back), and
// the saves this tab has out are counted: a reload that began before a save, or while one is out,
// may answer with what was there before it (see refreshTasks).

let client: typeof Client;
let sent: Sent[];
/** Answers held by the test, given when it chooses: one per request, in order. */
let held: ((answer: Response | Error) => void)[];

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage());
  sent = answerRequests(
    () =>
      new Promise<Response>((resolve, reject) =>
        held.push((answer) => (answer instanceof Error ? reject(answer) : resolve(answer))),
      ),
  );
  client = await import('./client');
});

beforeEach(() => {
  sent.length = 0;
  held = [];
});

/** Lets the client handle what just happened. */
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('the tab id', () => {
  it('is on every request', async () => {
    const read = client.api.GET('/projects');
    const save = client.api.POST('/projects', { body: { name: 'P' } });
    await settle();
    held.forEach((answer) => answer(json({})));
    await Promise.all([read, save]);
    expect(sent.map((request) => request.clientId)).toEqual([client.CLIENT_ID, client.CLIENT_ID]);
  });
});

describe('the saves this tab has out', () => {
  it('counts saves, not reads', async () => {
    const start = client.savesStarted();
    const read = client.api.GET('/projects');
    await settle();
    expect(client.savesStarted()).toBe(start);
    expect(client.savesInFlight()).toBe(false);

    const save = client.api.PATCH('/projects/{id}', {
      params: { path: { id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' } },
      body: { name: 'P' },
    });
    await settle();
    expect(client.savesStarted()).toBe(start + 1);
    expect(client.savesInFlight()).toBe(true);

    held.forEach((answer) => answer(json({})));
    await Promise.all([read, save]);
    expect(client.savesInFlight()).toBe(false);
  });

  it('a save the network lost is no longer out either', async () => {
    const save = client.api.DELETE('/tasks/{id}', {
      params: { path: { id: '0b1f1d6e-3c1a-4e0a-9d8b-5a5f6f7c8d90' } },
    });
    await settle();
    expect(client.savesInFlight()).toBe(true);
    held[0]!(new TypeError('Failed to fetch'));
    await save.catch(() => undefined);
    expect(client.savesInFlight()).toBe(false);
  });

  it('savesDone waits for the last save out, and is done at once when there is none', async () => {
    await expect(client.savesDone()).resolves.toBeUndefined();

    const first = client.api.POST('/projects', { body: { name: 'A' } });
    const second = client.api.POST('/projects', { body: { name: 'B' } });
    await settle();
    let done = false;
    void client.savesDone().then(() => (done = true));

    held[0]!(json({}, 201));
    await first;
    await settle();
    expect(done).toBe(false);

    held[1]!(json({}, 201));
    await second;
    await settle();
    expect(done).toBe(true);
  });
});
