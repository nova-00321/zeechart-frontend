import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as UndoApi from './undo';
import { answerRequests, json, memoryStorage, type Sent } from '../test/helpers';

// The undo buttons read what Undo and Redo would do from GET /projects/:id/undo-state (backend #57
// renamed it; the old GET /projects/:id/undo is a deprecated alias that will go). Undo and redo
// themselves stay POST /projects/:id/undo and /redo. Tested through the real API client.

const PROJECT = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
const STATE = { undo: { summary: 'Renamed “Design”' }, redo: null };

let sent: Sent[];
let undo: typeof UndoApi;

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage({ 'zeechart-token': 'a-token' }));
  sent = answerRequests((request) => (request.method === 'GET' ? json(STATE) : json({ ok: true })));
  undo = await import('./undo');
});

beforeEach(() => {
  sent.length = 0;
});

describe('undo API', () => {
  it('reads the undo state from GET /projects/:id/undo-state', async () => {
    await expect(undo.getUndoState(PROJECT)).resolves.toEqual(STATE);
    expect(sent.map((request) => `${request.method} ${request.path}`)).toEqual([
      `GET /projects/${PROJECT}/undo-state`,
    ]);
  });

  it('never calls the deprecated GET /projects/:id/undo', async () => {
    await undo.getUndoState(PROJECT);
    expect(sent.filter((r) => r.method === 'GET' && r.path.endsWith('/undo'))).toEqual([]);
  });
});
