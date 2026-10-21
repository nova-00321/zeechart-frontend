import { vi, type Mock } from 'vitest';
import { ROUTES } from '../api/routes';

// A stand-in for `send` (shared/api) for the tests of the slices and screens: each call is handed
// to a mock named for what it does (`tasksApi.updateTask(id, patch)`), so a test says what the
// server answers (`tasksApi.listTasks.mockResolvedValue([...])`) and checks what was sent
// (`expect(tasksApi.moveTask).toHaveBeenCalledWith('t1', null, 0)`).
//
// Use it in a spec with:
//   vi.mock('../../../shared/api', async () => (await import('<path>/shared/test/api-mocks')).apiModule);

// Any arguments and any answer: each test decides what its mock is given and answers.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyMock = Mock<(...args: any[]) => any>;

const mocks = <Names extends string>(...names: Names[]) =>
  Object.fromEntries(names.map((name) => [name, vi.fn()])) as Record<Names, AnyMock>;

export const authApi = mocks('signIn', 'signUp', 'me');
export const projectsApi = mocks(
  'listProjects',
  'createProject',
  'renameProject',
  'archiveProject',
  'reopenProject',
  'deleteProject',
);
export const tasksApi = mocks(
  'listTasks',
  'createTask',
  'updateTask',
  'moveTask',
  'changeTaskType',
  'deleteTask',
);
export const dependenciesApi = mocks(
  'listDependencies',
  'createDependency',
  'updateDependency',
  'deleteDependency',
);
export const eventsApi = mocks('listEvents', 'createEvent', 'updateEvent', 'deleteEvent');
export const membersApi = mocks(
  'listMembers',
  'changeRole',
  'removeMember',
  'inviteMember',
  'listInvitations',
  'cancelInvitation',
  'renewInviteLink',
  'previewInvite',
  'acceptInvite',
);
export const versionsApi = mocks(
  'listVersions',
  'getVersion',
  'saveVersion',
  'starVersion',
  'restoreVersion',
  'copyVersion',
);
export const undoApi = mocks('getUndoState', 'step');

/** Forgets every call and answer of every mock. */
export const resetApiMocks = () =>
  [
    authApi,
    projectsApi,
    tasksApi,
    dependenciesApi,
    eventsApi,
    membersApi,
    versionsApi,
    undoApi,
  ].forEach((group) => Object.values(group).forEach((mock) => mock.mockReset()));

interface Init {
  params?: { path?: { id?: string }; query?: { projectId?: string } };
  body?: Record<string, unknown>;
}

/** The fake `send`: finds the mock for the verb and route. */
export const send = vi.fn((verb: string, route: string, init: Init = {}) => {
  const id = init.params?.path?.id as string;
  const projectId = init.params?.query?.projectId as string;
  const body = (init.body ?? {}) as Record<string, never>;
  const R = ROUTES;
  switch (`${verb} ${route}`) {
    case `post ${R.auth.signIn}`:
      return authApi.signIn!(body);
    case `post ${R.auth.signUp}`:
      return authApi.signUp!(body);
    case `get ${R.auth.me}`:
      return authApi.me!();
    case `get ${R.projects.root}`:
      return projectsApi.listProjects!();
    case `post ${R.projects.root}`:
      return projectsApi.createProject!(body);
    case `patch ${R.projects.byId}`:
      if ('archived' in body) {
        return body.archived ? projectsApi.archiveProject!(id) : projectsApi.reopenProject!(id);
      }
      return projectsApi.renameProject!(id, body.name);
    case `delete ${R.projects.byId}`:
      return projectsApi.deleteProject!(id);
    case `get ${R.tasks.root}`:
      return tasksApi.listTasks!(projectId);
    case `post ${R.tasks.root}`:
      return tasksApi.createTask!(body);
    case `patch ${R.tasks.byId}`:
      return tasksApi.updateTask!(id, body);
    case `patch ${R.tasks.move}`:
      return tasksApi.moveTask!(id, body.parentId, body.index);
    case `patch ${R.tasks.type}`:
      return tasksApi.changeTaskType!(id, body.type);
    case `delete ${R.tasks.byId}`:
      return tasksApi.deleteTask!(id);
    case `get ${R.dependencies.root}`:
      return dependenciesApi.listDependencies!(projectId);
    case `post ${R.dependencies.root}`:
      return dependenciesApi.createDependency!(body);
    case `patch ${R.dependencies.byId}`:
      return dependenciesApi.updateDependency!(id, body);
    case `delete ${R.dependencies.byId}`:
      return dependenciesApi.deleteDependency!(id);
    case `get ${R.events.root}`:
      return eventsApi.listEvents!(projectId);
    case `post ${R.events.root}`:
      return eventsApi.createEvent!(body);
    case `patch ${R.events.byId}`:
      return eventsApi.updateEvent!(id, body);
    case `delete ${R.events.byId}`:
      return eventsApi.deleteEvent!(id);
    case `get ${R.projects.members}`:
      return membersApi.listMembers!(id);
    case `patch ${R.members.byId}`:
      return membersApi.changeRole!(id, body.role);
    case `delete ${R.members.byId}`:
      return membersApi.removeMember!(id);
    case `get ${R.projects.invitations}`:
      return membersApi.listInvitations!(id);
    case `post ${R.projects.invitations}`:
      return membersApi.inviteMember!(id, body);
    case `delete ${R.invitations.byId}`:
      return membersApi.cancelInvitation!(id);
    case `post ${R.invitations.link}`:
      return membersApi.renewInviteLink!(id);
    case `post ${R.invites.preview}`:
      return membersApi.previewInvite!(body.token);
    case `post ${R.invites.accept}`:
      return membersApi.acceptInvite!(body.token);
    case `get ${R.projects.versions}`:
      return versionsApi.listVersions!(id);
    case `post ${R.projects.versions}`:
      return versionsApi.saveVersion!(id);
    case `get ${R.versions.byId}`:
      return versionsApi.getVersion!(id);
    case `patch ${R.versions.byId}`:
      return versionsApi.starVersion!(id, body.starred);
    case `post ${R.versions.restore}`:
      return versionsApi.restoreVersion!(id);
    case `post ${R.versions.copy}`:
      return versionsApi.copyVersion!(id);
    case `get ${R.projects.undoState}`:
      return undoApi.getUndoState!(id);
    case `post ${R.projects.undo}`:
      return undoApi.step!(id, 'undo');
    case `post ${R.projects.redo}`:
      return undoApi.step!(id, 'redo');
    default:
      throw new Error(`api-mocks: no mock for ${verb} ${route}`);
  }
});

/** What a spec's `vi.mock('…/shared/api', …)` answers with. */
export const apiModule = { send };
