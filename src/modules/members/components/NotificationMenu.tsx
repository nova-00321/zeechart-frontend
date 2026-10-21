import { useMemo, useState } from 'react';
import { BellIcon } from '../../../shared/icons/icons';
import Dropdown from '../../../shared/ui/components/Dropdown';
import { useAppStore } from '../../../shared/store/app-store';
import { timeAgo } from '../../../shared/utils/time';
import { invitationsOf, isUnread, readSeen, writeSeen } from '../lib/invitations';

/**
 * The header's bell: the projects you were invited to, newest first, with a badge for the ones not
 * seen yet. Opening it marks them seen (they stay highlighted while it is open). Picking one opens
 * that project. A new invitation shows up as soon as the project list reloads: at once when live
 * updates are on (see live-sync), otherwise on the next load.
 */
export default function NotificationMenu() {
  const user = useAppStore((state) => state.user);
  const projects = useAppStore((state) => state.projects);
  const invitations = useMemo(() => invitationsOf(projects), [projects]);
  const [seen, setSeen] = useState(() => (user ? readSeen(user.id) : null));
  // The ones that were new when the menu opened: still marked while it is open.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  if (!user) return null;

  const unread = invitations.filter((invitation) => isUnread(invitation, seen));
  const newest = invitations[0];

  const onOpenChange = (open: boolean) => {
    if (!open) return setFresh(new Set());
    setFresh(new Set(unread.map((invitation) => invitation.projectId)));
    if (newest && unread.length > 0) {
      writeSeen(user.id, newest.at);
      setSeen(newest.at);
    }
  };

  return (
    <Dropdown
      align="end"
      onOpenChange={onOpenChange}
      className="w-80 max-w-[calc(100vw-2rem)]"
      trigger={
        <button
          type="button"
          aria-label={unread.length > 0 ? `Notifications: ${unread.length} new` : 'Notifications'}
          className="relative btn btn-ghost btn-icon"
        >
          <BellIcon />
          {unread.length > 0 && (
            <span
              aria-hidden
              className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[0.625rem] leading-none font-semibold text-white tabular-nums"
            >
              {unread.length > 9 ? '9+' : unread.length}
            </span>
          )}
        </button>
      }
    >
      <Dropdown.Label>Notifications</Dropdown.Label>
      {invitations.length === 0 ? (
        <p className="px-2.5 pt-1 pb-2.5 text-body text-ink-muted">
          Nothing yet. When someone invites you to a project, it shows up here.
        </p>
      ) : (
        <div className="max-h-80 overflow-y-auto">
          {invitations.map((invitation) => (
            <Dropdown.Item
              key={invitation.projectId}
              onSelect={() => useAppStore.getState().selectProject(invitation.projectId)}
            >
              <span
                aria-hidden
                className={`mt-1.5 size-2 shrink-0 self-start rounded-full ${fresh.has(invitation.projectId) ? 'bg-accent' : 'bg-transparent'}`}
              />
              <span className="flex min-w-0 flex-col">
                <span className="text-ink">
                  <span className="font-semibold">{invitation.by}</span> invited you to{' '}
                  <span className="font-semibold">“{invitation.projectName}”</span>
                  {fresh.has(invitation.projectId) && <span className="sr-only"> (new)</span>}
                </span>
                <span className="text-caption text-ink-muted">{timeAgo(invitation.at)}</span>
              </span>
            </Dropdown.Item>
          ))}
        </div>
      )}
    </Dropdown>
  );
}
