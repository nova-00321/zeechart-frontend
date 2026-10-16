import { beforeAll, describe, expect, it, vi } from 'vitest';
import type * as Auth from './auth';
import type * as Dependencies from './dependencies';
import type * as Events from './events';
import type * as Members from './members';
import type * as Projects from './projects';
import type * as Tasks from './tasks';
import type * as Undo from './undo';
import type * as Versions from './versions';
import { answerRequests, json, memoryStorage } from '../test/helpers';

// What every API function says when the server refuses (#72: they all go through call() and
// callNoContent() now). Each message is the one the function gave before, through the real API
// client; only the server's answers are the test's.

const ID = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
const WHY = { message: 'The server says why' };
const SERVER_PROBLEM = 'The server ran into a problem. Try again in a moment.';

/** The next answer: status and body (none: no body, as a 204 or a bare error). */
let next: { status: number; body?: unknown; unreachable?: boolean } = { status: 200 };
const answer = () => {
  // As fetch fails when nothing answers.
  if (next.unreachable) throw new TypeError('Failed to fetch');
  return next.body === undefined
    ? new Response(null, { status: next.status })
    : json(next.body, next.status);
};

let auth: typeof Auth;
let dependencies: typeof Dependencies;
let events: typeof Events;
let members: typeof Members;
let projects: typeof Projects;
let tasks: typeof Tasks;
let undo: typeof Undo;
let versions: typeof Versions;

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage({ 'zeechart-token': 'a-token' }));
  answerRequests(() => answer());
  [auth, dependencies, events, members, projects, tasks, undo, versions] = await Promise.all([
    import('./auth'),
    import('./dependencies'),
    import('./events'),
    import('./members'),
    import('./projects'),
    import('./tasks'),
    import('./undo'),
    import('./versions'),
  ]);
});

/** Every function, called with plain arguments, and the sentence it falls back on. */
const ALL: [name: string, run: () => Promise<unknown>, fallback: string][] = [
  [
    'signUp',
    () => auth.signUp({ name: 'A', email: 'a@b.c', password: 'p' }),
    "Couldn't create the account. Try again.",
  ],
  ['signIn', () => auth.signIn({ email: 'a@b.c', password: 'p' }), "Couldn't sign in. Try again."],
  ['me', () => auth.me(), "Couldn't check the sign-in."],
  [
    'listDependencies',
    () => dependencies.listDependencies(ID),
    "Couldn't load the links between tasks.",
  ],
  [
    'createDependency',
    () => dependencies.createDependency({ fromTaskId: ID, toTaskId: ID }),
    "Couldn't link the tasks.",
  ],
  [
    'updateDependency',
    () => dependencies.updateDependency(ID, { lagDays: 1 }),
    "Couldn't change the link.",
  ],
  ['deleteDependency', () => dependencies.deleteDependency(ID), "Couldn't remove the link."],
  ['listEvents', () => events.listEvents(ID), "Couldn't load the events."],
  [
    'createEvent',
    () =>
      events.createEvent({
        projectId: ID,
        name: 'E',
        color: '#2a78d6',
        startDate: '2026-11-02',
        endDate: '2026-11-02',
      }),
    "Couldn't add the event.",
  ],
  ['updateEvent', () => events.updateEvent(ID, { name: 'E' }), "Couldn't save the event."],
  ['deleteEvent', () => events.deleteEvent(ID), "Couldn't delete the event."],
  ['listMembers', () => members.listMembers(ID), "Couldn't load the members."],
  ['changeRole', () => members.changeRole(ID, 'editor'), "Couldn't change the role."],
  ['removeMember', () => members.removeMember(ID), "Couldn't remove them."],
  [
    'inviteMember',
    () => members.inviteMember(ID, { email: 'a@b.c', role: 'editor' }),
    "Couldn't invite them.",
  ],
  ['listInvitations', () => members.listInvitations(ID), "Couldn't load the invitations."],
  ['cancelInvitation', () => members.cancelInvitation(ID), "Couldn't cancel the invitation."],
  ['renewInviteLink', () => members.renewInviteLink(ID), "Couldn't make a new link."],
  ['previewInvite', () => members.previewInvite('secret'), "Couldn't open the invite link."],
  ['acceptInvite', () => members.acceptInvite('secret'), "Couldn't join the project."],
  ['listProjects', () => projects.listProjects(), "Couldn't load projects."],
  ['createProject', () => projects.createProject({ name: 'P' }), "Couldn't create the project."],
  ['renameProject', () => projects.renameProject(ID, 'P'), "Couldn't rename the project."],
  ['archiveProject', () => projects.archiveProject(ID), "Couldn't archive the project."],
  ['reopenProject', () => projects.reopenProject(ID), "Couldn't reopen the project."],
  ['deleteProject', () => projects.deleteProject(ID), "Couldn't delete the project."],
  ['listTasks', () => tasks.listTasks(ID), "Couldn't load the tasks."],
  [
    'createTask',
    () =>
      tasks.createTask({
        projectId: ID,
        name: 'T',
        color: '#2a78d6',
        startDate: '2026-11-02',
        endDate: '2026-11-03',
      }),
    "Couldn't add the task.",
  ],
  ['deleteTask', () => tasks.deleteTask(ID), "Couldn't delete the task."],
  ['updateTask', () => tasks.updateTask(ID, { name: 'T' }), "Couldn't save the task."],
  ['moveTask', () => tasks.moveTask(ID, null, 0), "Couldn't move the task."],
  ['changeTaskType', () => tasks.changeTaskType(ID, 'group'), "Couldn't change the task's type."],
  ['getUndoState', () => undo.getUndoState(ID), "Couldn't load undo."],
  ['undo', () => undo.step(ID, 'undo'), "Couldn't undo."],
  ['redo', () => undo.step(ID, 'redo'), "Couldn't redo."],
  ['listVersions', () => versions.listVersions(ID), "Couldn't load the versions."],
  ['getVersion', () => versions.getVersion(ID), "Couldn't load that version."],
  ['saveVersion', () => versions.saveVersion(ID), "Couldn't save a version."],
  ['starVersion', () => versions.starVersion(ID, true), "Couldn't change the star."],
  ['restoreVersion', () => versions.restoreVersion(ID), "Couldn't restore that version."],
  ['copyVersion', () => versions.copyVersion(ID), "Couldn't make a project from that version."],
];

/** What a status says instead of the fallback, for the functions that say something else. */
const SPECIAL: Record<string, Partial<Record<number, string | 'done'>>> = {
  signUp: { 409: 'An account with this email already exists.' },
  signIn: { 401: 'The email or password is incorrect.' },
  updateDependency: { 404: 'That link no longer exists.' },
  deleteDependency: { 404: 'done' },
  updateEvent: { 404: 'That event no longer exists.' },
  deleteEvent: { 404: 'done' },
  createProject: { 409: 'You already have a project with this name.' },
  renameProject: { 404: 'That project no longer exists.' },
  archiveProject: { 404: 'That project no longer exists.' },
  reopenProject: { 404: 'That project no longer exists.' },
  deleteProject: { 404: 'That project no longer exists.' },
  deleteTask: { 404: 'That task no longer exists.' },
  updateTask: { 404: 'That task no longer exists.' },
};

/** Statuses whose answer is the server's own words (a body without words: the text here). */
const THEIRS: Record<string, [status: number, orElse: string]> = {
  changeRole: [409, "Couldn't change the role."],
  removeMember: [409, "Couldn't remove them."],
  inviteMember: [409, "Couldn't invite them."],
  undo: [409, "Couldn't undo."],
  redo: [409, "Couldn't redo."],
  previewInvite: [404, 'This invite link is no longer valid.'],
  acceptInvite: [404, 'This invite link is no longer valid.'],
  renameProject: [409, 'You already have a project with this name'],
};

const failure = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return error as { message: string; status?: number };
  }
  return 'done';
};

describe.each(ALL)('%s', (name, run, fallback) => {
  it("uses the server's words for a bad request (400) or a role that can't (403)", async () => {
    next = { status: 400, body: WHY };
    expect(await failure(run)).toMatchObject({ message: WHY.message, status: 400 });
    next = { status: 403, body: WHY };
    expect(await failure(run)).toMatchObject({ message: WHY.message, status: 403 });
  });

  it('says the server had a problem for a 500, whatever it sent', async () => {
    next = { status: 500, body: WHY };
    expect(await failure(run)).toMatchObject({ message: SERVER_PROBLEM, status: 500 });
  });

  it('says its own sentence, or what it says for that status (401, 404, 409)', async () => {
    for (const status of [401, 404, 409]) {
      if (THEIRS[name]?.[0] === status) continue;
      next = { status, body: { message: 'internal words' } };
      const said = SPECIAL[name]?.[status] ?? fallback;
      const got = await failure(run);
      expect([status, got === 'done' ? 'done' : got.message]).toEqual([status, said]);
    }
  });

  if (THEIRS[name]) {
    const [status, orElse] = THEIRS[name];
    it(`gives the server's words for ${status}, or "${orElse}" without any`, async () => {
      next = { status, body: WHY };
      expect(await failure(run)).toMatchObject({ message: WHY.message, status });
      next = { status, body: {} };
      expect(await failure(run)).toMatchObject({ message: orElse, status });
    });
  }
});

describe('when it works', () => {
  it('answers the data the server sent', async () => {
    next = { status: 200, body: [{ id: ID, name: 'T' }] };
    await expect(tasks.listTasks(ID)).resolves.toEqual([{ id: ID, name: 'T' }]);
  });

  it('a delete answered with no body (204) is done', async () => {
    next = { status: 204 };
    await expect(tasks.deleteTask(ID)).resolves.toBeUndefined();
    await expect(projects.deleteProject(ID)).resolves.toBeUndefined();
  });

  it('a save someone else overtook is still a ConflictError (409 with details)', async () => {
    next = {
      status: 409,
      body: { message: 'Bob changed it meanwhile', details: { conflict: true } },
    };
    await expect(tasks.updateTask(ID, { name: 'T' })).rejects.toMatchObject({
      name: 'ConflictError',
      message: 'Bob changed it meanwhile',
    });
  });

  it('no server: "Can\'t reach the server"', async () => {
    next = { status: 0, unreachable: true };
    await expect(tasks.listTasks(ID)).rejects.toThrow("Can't reach the server.");
  });
});
