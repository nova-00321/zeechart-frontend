import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as RowVersions from './row-versions';
import type * as TasksApi from './tasks';
import { answerRequests, json, memoryStorage, type Sent } from '../test/helpers';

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
let tasks: typeof TasksApi;

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage({ 'zeechart-token': 'a-token' }));
  sent = answerRequests((request) => respond(request));
  versions = await import('./row-versions');
  tasks = await import('./tasks');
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
    const projects = await import('./projects');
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
    expect(await conflict!.retry()).toBe(true);

    expect(saves().map((request) => [request.ifMatch, request.body])).toEqual([
      ['3', { name: 'Mine' }],
      ['5', { name: 'Mine' }],
    ]);
    expect(versions.versionOf(TASK)).toBe(6);
  });
});
