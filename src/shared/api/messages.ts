import { THEIRS, theirs } from './core/errors';
import type { PathMessage, PathOf, Verb } from '.';
import { ROUTES } from './routes';

// What a failed call says, per route and verb, grouped by what it is about. A route with no entry
// here says 'Something went wrong. Try again.' (send.ts). A call can also bring its own words
// (`fallback`, `byStatus`), as archiving a project does.

const table = new Map<string, PathMessage>();

const on =
  <V extends Verb>(verb: V) =>
  <P extends PathOf<V>>(path: P, message: PathMessage) =>
    void table.set(`${verb} ${path}`, message);

const get = on('get');
const post = on('post');
const patch = on('patch');
const del = on('delete');

/** The words for a failed call of `verb` on `path`, if there are any. */
export const messageFor = (verb: Verb, path: string): PathMessage | undefined =>
  table.get(`${verb} ${path}`);

// Accounts
post(ROUTES.auth.signUp, {
  fallback: "Couldn't create the account. Try again.",
  byStatus: { 409: 'An account with this email already exists.' },
});
post(ROUTES.auth.signIn, {
  fallback: "Couldn't sign in. Try again.",
  byStatus: { 401: 'The email or password is incorrect.' },
});
get(ROUTES.auth.me, { fallback: "Couldn't check the sign-in." });

// Projects
get(ROUTES.projects.root, { fallback: "Couldn't load projects." });
post(ROUTES.projects.root, {
  fallback: "Couldn't create the project.",
  byStatus: { 409: 'You already have a project with this name.' },
});
patch(ROUTES.projects.byId, {
  fallback: "Couldn't save the project.",
  byStatus: {
    404: 'That project no longer exists.',
    409: theirs('You already have a project with this name'),
  },
});
del(ROUTES.projects.byId, {
  fallback: "Couldn't delete the project.",
  byStatus: { 404: 'That project no longer exists.' },
});

// Members and invitations
get(ROUTES.projects.members, { fallback: "Couldn't load the members." });
patch(ROUTES.members.byId, { fallback: "Couldn't change the role.", byStatus: { 409: THEIRS } });
del(ROUTES.members.byId, { fallback: "Couldn't remove them.", byStatus: { 409: THEIRS } });
get(ROUTES.projects.invitations, { fallback: "Couldn't load the invitations." });
post(ROUTES.projects.invitations, { fallback: "Couldn't invite them.", byStatus: { 409: THEIRS } });
del(ROUTES.invitations.byId, { fallback: "Couldn't cancel the invitation." });
post(ROUTES.invitations.link, { fallback: "Couldn't make a new link." });

// Invite links: unknown, expired, or its inviter is no longer an owner (404).
const LINK_GONE = { 404: theirs('This invite link is no longer valid.') };
post(ROUTES.invites.preview, { fallback: "Couldn't open the invite link.", byStatus: LINK_GONE });
post(ROUTES.invites.accept, { fallback: "Couldn't join the project.", byStatus: LINK_GONE });

// Undo, redo and versions
get(ROUTES.projects.undoState, { fallback: "Couldn't load undo." });
post(ROUTES.projects.undo, { fallback: "Couldn't undo.", byStatus: { 409: THEIRS } });
post(ROUTES.projects.redo, { fallback: "Couldn't redo.", byStatus: { 409: THEIRS } });
get(ROUTES.projects.versions, { fallback: "Couldn't load the versions." });
post(ROUTES.projects.versions, { fallback: "Couldn't save a version." });
get(ROUTES.versions.byId, { fallback: "Couldn't load that version." });
patch(ROUTES.versions.byId, { fallback: "Couldn't change the star." });
post(ROUTES.versions.restore, { fallback: "Couldn't restore that version." });
post(ROUTES.versions.copy, { fallback: "Couldn't make a project from that version." });

// Tasks
get(ROUTES.tasks.root, { fallback: "Couldn't load the tasks." });
post(ROUTES.tasks.root, { fallback: "Couldn't add the task." });
patch(ROUTES.tasks.byId, {
  fallback: "Couldn't save the task.",
  byStatus: { 404: 'That task no longer exists.' },
});
patch(ROUTES.tasks.move, { fallback: "Couldn't move the task." });
patch(ROUTES.tasks.type, { fallback: "Couldn't change the task's type." });
del(ROUTES.tasks.byId, {
  fallback: "Couldn't delete the task.",
  byStatus: { 404: 'That task no longer exists.' },
});

// Links between tasks (a link that is already gone counts as removed)
get(ROUTES.dependencies.root, { fallback: "Couldn't load the links between tasks." });
post(ROUTES.dependencies.root, { fallback: "Couldn't link the tasks." });
patch(ROUTES.dependencies.byId, {
  fallback: "Couldn't change the link.",
  byStatus: { 404: 'That link no longer exists.' },
});
del(ROUTES.dependencies.byId, { fallback: "Couldn't remove the link.", alsoDone: [404] });

// Events (an event that is already gone counts as deleted)
get(ROUTES.events.root, { fallback: "Couldn't load the events." });
post(ROUTES.events.root, { fallback: "Couldn't add the event." });
patch(ROUTES.events.byId, {
  fallback: "Couldn't save the event.",
  byStatus: { 404: 'That event no longer exists.' },
});
del(ROUTES.events.byId, { fallback: "Couldn't delete the event.", alsoDone: [404] });
