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

export function readSeen(userId: string): string | null {
  try {
    return localStorage.getItem(seenKey(userId));
  } catch {
    return null;
  }
}

// The newest invitation's own time, not this computer's clock: a clock that runs behind would
// otherwise hide the next one.
export function writeSeen(userId: string, at: string) {
  try {
    localStorage.setItem(seenKey(userId), at);
  } catch {
    // Not remembered: they show as new again after a reload.
  }
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', 4.35],
  ['month', 12],
  ['year', Infinity],
];

/** "just now", "5 minutes ago", "yesterday", "3 weeks ago". */
export function timeAgo(iso: string, now = Date.now()): string {
  let amount = (Date.parse(iso) - now) / 1000;
  if (Math.abs(amount) < 45) return 'just now';
  for (const [unit, size] of STEPS) {
    if (Math.abs(amount) < size) return relative.format(Math.round(amount), unit);
    amount /= size;
  }
  return relative.format(Math.round(amount), 'year');
}
