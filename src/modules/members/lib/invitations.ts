import { readStored, writeStored } from '../../../shared/utils/storage';
import type { Project } from '../../../shared/api/types';

// Notifications of being invited to a project. The server keeps who added you to each project and
// when (with your project list), so they survive a reload and reach every device. Which ones you
// have seen is kept in this browser only: the time of the newest one seen, per account.

export interface Invitation {
  projectId: string;
  projectName: string;
  /** Who invited you. */
  by: string;
  /** When (ISO time, from the server's clock). */
  at: string;
}

/** The projects someone else added you to, newest first. */
export function invitationsOf(projects: Project[]): Invitation[] {
  return projects
    .flatMap((project) =>
      project.addedBy
        ? [
            {
              projectId: project.id,
              projectName: project.name,
              by: project.addedBy.name,
              at: project.joinedAt,
            },
          ]
        : [],
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Not seen yet: newer than the newest one seen (all of them when none was). */
export const isUnread = (invitation: Invitation, seen: string | null) =>
  seen === null || Date.parse(invitation.at) > Date.parse(seen);

const seenKey = (userId: string) => `zeechart-notifications-seen:${userId}`;

export const readSeen = (userId: string): string | null => readStored(seenKey(userId));

// The newest invitation's own time, not this computer's clock: a clock that runs behind would
// otherwise hide the next one.
export const writeSeen = (userId: string, at: string) => writeStored(seenKey(userId), at);
