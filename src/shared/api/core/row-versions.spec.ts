import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as RowVersions from './row-versions';
import type { send as Send } from '..';
import { ROUTES } from '../routes';
import { answerRequests, json, memoryStorage, type Sent } from '../../test/helpers';

// Conflict checks (backend #21): each save of a row says which version it was made from
// (If-Match), and a save refused because someone else changed the same thing reaches the conflict
// dialog, which can send it again over theirs. Tested through the real API client; only the
// server's answers are the test's.

const TASK = '0b1f1d6e-3c1a-4e0a-9d8b-5a5f6f7c8d90';
const PROJECT = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
const task = (version: number, name = 'Design') => ({
  id: TASK,
  projectId: PROJECT,
  name,
  version,
});

/** What the server answers next, per request; by default the task as it is. */
let respond: (sent: Sent) => Response;
let sent: Sent[];
let versions: typeof RowVersions;
/** The calls the tests make, as the API's `send` does them. */
let send: typeof Send;
const tasks = {
  listTasks: (projectId: string) =>
    send('get', ROUTES.tasks.root, { params: { query: { projectId } } }),
  createTask: (body: object) => send('post', ROUTES.tasks.root, { body: body as never }),
  updateTask: (id: string, body: object) =>
    send('patch', ROUTES.tasks.byId, { params: { path: { id } }, body: body as never }),
  moveTask: (id: string, parentId: string | null, index: number) =>
    send('patch', ROUTES.tasks.move, { params: { path: { id } }, body: { parentId, index } }),
};
const projects = {
  archiveProject: (id: string) =>
    send('patch', ROUTES.projects.byId, { params: { path: { id } }, body: { archived: true } }),
  reopenProject: (id: string) =>
    send('patch', ROUTES.projects.byId, { params: { path: { id } }, body: { archived: false } }),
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
  respond = (request) => (request.method === 'GET' ? json([task(3)]) : json(task(4)));
});

const saves = () => sent.filter((request) => request.method !== 'GET');

describe('a save says which version it was made from', () => {
  it('sends the version last seen of the row (If-Match)', async () => {
    await tasks.listTasks(PROJECT);
    expect(versions.versionOf(TASK)).toBe(3);

    await tasks.updateTask(TASK, { name: 'Design v2' });

    expect(saves()).toEqual([
      expect.objectContaining({ method: 'PATCH', path: `/tasks/${TASK}`, ifMatch: '3' }),
    ]);
    // Its answer is now the version seen.
    expect(versions.versionOf(TASK)).toBe(4);
  });

  it('sends the version a dialog was opened on, not one seen since (withBaseVersions)', async () => {
    await tasks.listTasks(PROJECT);
    await versions.withBaseVersions({ [TASK]: 2 }, () => tasks.updateTask(TASK, { name: 'X' }));
    expect(saves()[0]).toMatchObject({ ifMatch: '2' });
  });

  it('sends none when creating a row (there is no version yet)', async () => {
    respond = () => json(task(1), 201);
    await tasks.createTask({ name: 'New', projectId: PROJECT } as never);
    expect(saves()[0]).toMatchObject({ method: 'POST', ifMatch: null });
  });
});

// Backend #57 removed /projects/:id/archive, /reopen and /tasks/:id/parent: archiving is a PATCH
// of the project, and a task changes group only through /move. Both still say their version.
describe('the one route for each change (backend #57)', () => {
  const project = (version: number, archived: boolean) => ({
    id: PROJECT,
    name: 'Launch',
    archived,
    version,
  });

  it('archives and reopens with PATCH /projects/:id { archived }, with the version seen', async () => {
    // Each answer is one version newer than the one the save was made from.
    respond = (request) =>
      json(
        project(Number(request.ifMatch ?? 0) + 1, (request.body as { archived: boolean }).archived),
      );

    await projects.archiveProject(PROJECT);
    await projects.reopenProject(PROJECT);

    expect(sent).toEqual([
      expect.objectContaining({
        method: 'PATCH',
        path: `/projects/${PROJECT}`,
        body: { archived: true },
        ifMatch: null,
      }),
      expect.objectContaining({
        method: 'PATCH',
        path: `/projects/${PROJECT}`,
        body: { archived: false },
        ifMatch: '1',
      }),
    ]);
  });

  it('moves a task into a group with /move, with the version seen', async () => {
    const GROUP = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    await tasks.listTasks(PROJECT);

    await tasks.moveTask(TASK, GROUP, 0);

    expect(saves()).toEqual([
      expect.objectContaining({
        method: 'PATCH',
        path: `/tasks/${TASK}/move`,
        body: { parentId: GROUP, index: 0 },
        ifMatch: '3',
      }),
    ]);
  });
});

describe('a save refused because someone else changed it', () => {
  const refused = () =>
    json(
      {
        statusCode: 409,
        message: 'Bob changed the name of “Design” meanwhile. Your change wasn’t saved',
        details: {
          conflict: true,
          fields: ['name'],
          changedBy: { id: 'bob', name: 'Bob' },
          current: { id: TASK, name: 'Bob’s name' },
          version: 5,
        },
      },
      409,
    );

  it('reaches the conflict dialog with who changed what, and the save fails', async () => {
    await tasks.listTasks(PROJECT);
    const heard: RowVersions.Conflict[] = [];
    const stop = versions.onConflict((conflict) => heard.push(conflict));
    respond = (request) => (request.method === 'GET' ? json([task(3)]) : refused());

    await expect(tasks.updateTask(TASK, { name: 'Mine' })).rejects.toThrow(/Bob changed the name/);
    stop();

    expect(heard).toHaveLength(1);
    expect(heard[0]!.details).toMatchObject({ fields: ['name'], changedBy: { name: 'Bob' } });
    // What is there now is the version known from here on.
    expect(versions.versionOf(TASK)).toBe(5);
  });

  it('"Use mine" sends the same save again over their version, and knows the new one', async () => {
    await tasks.listTasks(PROJECT);
    let conflict: RowVersions.Conflict | undefined;
    const stop = versions.onConflict((heard) => (conflict = heard));
    respond = () => refused();
    await tasks.updateTask(TASK, { name: 'Mine' }).catch(() => undefined);
    stop();

    respond = () => json(task(6, 'Mine'));
    expect(await conflict!.retry()).toBe('saved');

    expect(saves().map((request) => [request.ifMatch, request.body])).toEqual([
      ['3', { name: 'Mine' }],
      ['5', { name: 'Mine' }],
    ]);
    expect(versions.versionOf(TASK)).toBe(6);
  });
});

// #73: "Use mine" sends the save again through the API client, like any request, not with a raw
// fetch: this tab's id and the token as they are now, the save counted as in flight, a 401 ending
// the session, and a refusal in turn told to the conflict dialog.
describe('"Use mine" goes through the API client (#73)', () => {
  const refusedBy = (who: string, version: number) =>
    json(
      {
        statusCode: 409,
        message: `${who} changed the name of “Design” meanwhile. Your change wasn’t saved`,
        details: {
          conflict: true,
          fields: ['name'],
          changedBy: { id: who, name: who },
          current: { id: TASK, name: `${who}’s name` },
          version,
        },
      },
      409,
    );

  /** A save of the task refused by Bob (version 5): the conflict the dialog would show. */
  const conflictOnSave = async () => {
    await tasks.listTasks(PROJECT);
    let conflict: RowVersions.Conflict | undefined;
    const stop = versions.onConflict((heard) => (conflict = heard));
    respond = (request) => (request.method === 'GET' ? json([task(3)]) : refusedBy('Bob', 5));
    await tasks.updateTask(TASK, { name: 'Mine' }).catch(() => undefined);
    stop();
    sent.length = 0;
    return conflict!;
  };

  it("carries this tab's id and the token as it is now, over their version", async () => {
    const { CLIENT_ID } = await import('./client');
    const session = await import('./session');
    const conflict = await conflictOnSave();
    // Signed in again meanwhile (another token): the retry says the one it has now.
    session.setToken('a-newer-token');
    respond = () => json(task(6, 'Mine'));
    try {
      await expect(conflict.retry()).resolves.toBe('saved');
    } finally {
      session.setToken('a-token');
    }
    expect(sent).toEqual([
      expect.objectContaining({
        method: 'PATCH',
        path: `/tasks/${TASK}`,
        ifMatch: '5',
        authorization: 'Bearer a-newer-token',
        clientId: CLIENT_ID,
        body: { name: 'Mine' },
      }),
    ]);
    expect(versions.versionOf(TASK)).toBe(6);
  });

  it('goes over the version the dialog showed, not one that came in since', async () => {
    const conflict = await conflictOnSave();
    // A live update brings version 6 while the dialog is open: "Use mine" must not write over a
    // change the user hasn't seen (the server refuses it, and the dialog asks about that one).
    versions.rememberChanges({ tasks: { upsert: [{ id: TASK, version: 6 }] } });
    respond = () => refusedBy('Cy', 6);
    await expect(conflict.retry()).resolves.toBe('conflict');
    expect(sent.map((request) => request.ifMatch)).toEqual(['5']);
  });

  it('counts as a save in flight until its answer (a reload waits for it)', async () => {
    const client = await import('./client');
    const conflict = await conflictOnSave();
    let answer: (response: Response) => void = () => undefined;
    respond = () => new Promise<Response>((resolve) => (answer = resolve)) as never;
    const started = client.savesStarted();

    const retried = conflict.retry();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(client.savesInFlight()).toBe(true);
    expect(client.savesStarted()).toBe(started + 1);

    answer(json(task(6, 'Mine')));
    await expect(retried).resolves.toBe('saved');
    expect(client.savesInFlight()).toBe(false);
  });

  it('a 401 on the way ends the session, as for any request', async () => {
    const session = await import('./session');
    const conflict = await conflictOnSave();
    const expired = vi.fn();
    const stop = session.onSessionExpired(expired);
    respond = () =>
      json({ statusCode: 401, message: 'Your session has ended. Sign in again' }, 401);
    try {
      await expect(conflict.retry()).resolves.toBe('failed');
    } finally {
      stop();
    }
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('changed again meanwhile: a new conflict reaches the dialog, with who changed it this time', async () => {
    const conflict = await conflictOnSave();
    const heard: RowVersions.Conflict[] = [];
    const stop = versions.onConflict((next) => heard.push(next));
    respond = () => refusedBy('Cy', 7);
    try {
      await expect(conflict.retry()).resolves.toBe('conflict');
    } finally {
      stop();
    }
    expect(heard.map((next) => [next.details.changedBy?.name, next.details.version])).toEqual([
      ['Cy', 7],
    ]);
    // A second "Use mine" goes over Cy's version.
    respond = () => json(task(8, 'Mine'));
    await expect(heard[0]!.retry()).resolves.toBe('saved');
    expect(sent.map((request) => request.ifMatch)).toEqual(['5', '7']);
  });

  it('gone meanwhile, or no server: failed (the dialog says it couldn’t be saved)', async () => {
    const conflict = await conflictOnSave();
    respond = () => json({ statusCode: 404, message: 'Task not found' }, 404);
    await expect(conflict.retry()).resolves.toBe('failed');
    respond = () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(conflict.retry()).resolves.toBe('failed');
  });
});
