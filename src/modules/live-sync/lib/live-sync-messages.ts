import type { RowChanges } from '../../../shared/api/types';
import type { LiveMember } from '../live-sync-slice';
import type { CursorAnchor } from './cursor-anchors';
import type { LiveCursor } from './live-cursors';

// The messages live sync hears over socket.io (backend docs/realtime.md), and what each kind of
// change makes this tab load again.

export type Entity =
  'project' | 'task' | 'dependency' | 'event' | 'member' | 'invitation' | 'revision' | 'version';
export interface ChangeMessage {
  projectId: string;
  entity: Entity;
  action: 'create' | 'update' | 'delete' | 'resync';
  id?: string;
  /** The rows the change wrote (backend #75); absent: load again. */
  changes?: RowChanges;
}

/** Who has a project open: one entry per tab (and who is signed in there), in the order they came. */
export interface PresenceMessage {
  projectId: string;
  members: LiveMember[];
}

export type Reload = 'tasks' | 'events' | 'projects' | 'members';
// Tasks and links load together: a link change can move tasks, and the reverse.
export const RELOADS: Record<Entity, Reload[]> = {
  task: ['tasks'],
  dependency: ['tasks'],
  event: ['events'],
  project: ['projects'],
  // Your role in it, or whether it is yours at all (and the invitations); and its members list.
  member: ['projects', 'members'],
  // Someone invited, a link renewed or taken up, an invitation cancelled: the members panel.
  invitation: ['members'],
  // Something was restored from the history: a task, an event or the project itself.
  revision: ['tasks', 'events', 'projects'],
  // A version was saved, starred or restored (a restore changes the whole project).
  version: ['tasks', 'events', 'projects'],
};
export const EVERYTHING: Reload[] = ['tasks', 'events', 'projects', 'members'];

/** Where someone else in the project points (see backend docs/realtime.md). */
export type CursorMessage = Omit<LiveCursor, 'x' | 'y' | 'at'> & {
  at?: CursorAnchor;
  projectId: string;
  x: number | null;
  y: number | null;
};
