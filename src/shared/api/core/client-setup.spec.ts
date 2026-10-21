import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Client from './client';
import { answerRequests, json, memoryStorage, type Sent } from '../../test/helpers';

// client.ts registers every middleware itself (#76). This file imports client.ts and nothing else
// from src/api, on purpose: before, the token and the row versions were only added because other
// modules had been imported first, for their side effects.

const TASK = '0b1f1d6e-3c1a-4e0a-9d8b-5a5f6f7c8d90';

let respond: (sent: Sent) => Response;
let sent: Sent[];
let client: typeof Client;

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage({ 'zeechart-token': 'a-token' }));
  sent = answerRequests((request) => respond(request));
  client = await import('./client');
});

beforeEach(() => {
  sent.length = 0;
  respond = () => json({ id: TASK, version: 4 });
});

describe('importing client.ts alone', () => {
  it("puts the tab's id and the sign-in token on a request", async () => {
    await client.api.PATCH('/tasks/{id}', { params: { path: { id: TASK } }, body: { name: 'X' } });

    expect(sent).toEqual([
      expect.objectContaining({ clientId: client.CLIENT_ID, authorization: 'Bearer a-token' }),
    ]);
  });

  it('counts a save as in flight until its answer', async () => {
    let answer: (response: Response) => void = () => undefined;
    respond = () => new Promise<Response>((resolve) => (answer = resolve)) as never;

    const saving = client.api.PATCH('/tasks/{id}', {
      params: { path: { id: TASK } },
      body: { name: 'X' },
    });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(client.savesInFlight()).toBe(true);
    answer(json({ id: TASK, version: 4 }));
    await saving;
    expect(client.savesInFlight()).toBe(false);
  });

  it("adds the row's version (If-Match) to a save, once the row has been seen", async () => {
    // The versions module is loaded by client.ts already; asking it for one changes nothing.
    const versions = await import('./row-versions');
    versions.rememberChanges({ tasks: { upsert: [{ id: TASK, version: 3 }] } });

    await client.api.PATCH('/tasks/{id}', { params: { path: { id: TASK } }, body: { name: 'X' } });

    expect(sent.at(-1)).toMatchObject({ ifMatch: '3' });
  });
});
