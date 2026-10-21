// Every route of the backend the app calls, in one place. Pass one to send(), after the verb
// (`send('post', ROUTES.auth.signIn, { body })`). A route with `{id}` takes its value in the
// call's `params.path`. The values are checked against the generated contract (types/schema.d.ts),
// so a route the backend renames or removes stops compiling where it is used.

export const ROUTES = {
  auth: {
    signUp: '/auth/signup',
    signIn: '/auth/signin',
    me: '/auth/me',
  },
  projects: {
    root: '/projects',
    byId: '/projects/{id}',
    members: '/projects/{id}/members',
    invitations: '/projects/{id}/invitations',
    versions: '/projects/{id}/versions',
    undoState: '/projects/{id}/undo-state',
    undo: '/projects/{id}/undo',
    redo: '/projects/{id}/redo',
  },
  members: {
    byId: '/members/{id}',
  },
  invitations: {
    byId: '/invitations/{id}',
    link: '/invitations/{id}/link',
  },
  invites: {
    preview: '/invites/preview',
    accept: '/invites/accept',
  },
  versions: {
    byId: '/versions/{id}',
    restore: '/versions/{id}/restore',
    copy: '/versions/{id}/copy',
  },
  tasks: {
    root: '/tasks',
    byId: '/tasks/{id}',
    move: '/tasks/{id}/move',
    type: '/tasks/{id}/type',
  },
  dependencies: {
    root: '/dependencies',
    byId: '/dependencies/{id}',
  },
  events: {
    root: '/events',
    byId: '/events/{id}',
  },
} as const;
