import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as RowVersions from './row-versions';
import type { send as Send } from '..';
import { ROUTES } from '../routes';
import { answerRequests, json, memoryStorage, type Sent } from '../../test/helpers';

// An answer is parsed once, by openapi-fetch (#76): the row versions and conflicts it carries are
// read from what it parsed, not by reading the body a second time.

const TASK = '0b1f1d6e-3c1a-4e0a-9d8b-5a5f6f7c8d90';
const PROJECT = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
const task = (version: number) => ({ id: TASK, projectId: PROJECT, name: 'Design', version });

let respond: (sent: Sent) => Response;
let sent: Sent[];
let versions: typeof RowVersions;
let send: typeof Send;
const tasks = {
  listTasks: (projectId: string) =>
    send('get', ROUTES.tasks.root, { params: { query: { projectId } } }),
  updateTask: (id: string, body: object) =>
    send('patch', ROUTES.tasks.byId, { params: { path: { id } }, body: body as never }),
};

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage({ 'zeechart-token': 'a-token' }));
  sent = answerRequests((request) => respond(request));
  versions = await import('./row-versions');
  ({ send } = await import('..'));
});

beforeEach(() => {
  sent.length = 0;
  versions.forgetVersions();
  respond = () => json(task(4));
});

/** How many times a body was read (openapi-fetch reads it with text(), then JSON.parse). */
const bodyReads = (spies: { mock: { calls: unknown[] } }[]) =>
  spies.reduce((count, spy) => count + spy.mock.calls.length, 0);

afterEach(() => vi.restoreAllMocks());

describe('an answer is parsed once', () => {
  it('a save: its body read once (by openapi-fetch), its version remembered', async () => {
    await tasks.listTasks(PROJECT).catch(() => undefined);
    const clone = vi.spyOn(Response.prototype, 'clone');
    const reads = [vi.spyOn(Response.prototype, 'json'), vi.spyOn(Response.prototype, 'text')];

    await tasks.updateTask(TASK, { name: 'X' });

    expect(clone).not.toHaveBeenCalled();
    expect(bodyReads(reads)).toBe(1);
    expect(versions.versionOf(TASK)).toBe(4);
  });

  it('a refused save: read once, and the conflict dialog still hears of it', async () => {
    respond = () =>
      json(
        {
          statusCode: 409,
          message: 'Bob changed the name meanwhile',
          details: {
            conflict: true,
            fields: ['name'],
            changedBy: { id: 'bob', name: 'Bob' },
            current: { id: TASK, name: 'Bob’s' },
            version: 5,
          },
        },
        409,
      );
    const heard: RowVersions.Conflict[] = [];
    const stop = versions.onConflict((conflict) => heard.push(conflict));
    const clone = vi.spyOn(Response.prototype, 'clone');
    const reads = [vi.spyOn(Response.prototype, 'json'), vi.spyOn(Response.prototype, 'text')];

    await expect(tasks.updateTask(TASK, { name: 'X' })).rejects.toMatchObject({
      name: 'ConflictError',
    });
    stop();

    expect(clone).not.toHaveBeenCalled();
    expect(bodyReads(reads)).toBe(1);
    expect(heard.map((conflict) => conflict.details.version)).toEqual([5]);
    expect(versions.versionOf(TASK)).toBe(5);
  });
});
