import { useState } from 'react';
import type { Invitation, Member, MemberRole } from '../../../shared/api/types';
import { CloseIcon, LinkIcon, UserPlusIcon, UsersIcon } from '../../../shared/icons/icons';
import Popover from '../../../shared/ui/components/Popover';
import Tooltip from '../../../shared/ui/components/Tooltip';
import { useAppStore } from '../../../shared/store/app-store';
import { expiresOn } from '../lib/invite-link';
import InviteModal from './InviteModal';
import { shortDayFormat } from '../../../shared/utils/date-format';

// Who is in the project on screen, beside the toolbar's "Here" chips: everyone invited, whether
// they have it open now, and their roles. An owner gets a switch for each one's role (Editor: may
// change tasks, links and events; Viewer: may only look) and can remove people; anyone can leave.
// Below them, the people invited by email who have no account yet ("Pending"): they join with the
// invitation's secret link; owners can copy a new one, or cancel.
// The lists load when the panel opens and follow changes live (see live-sync).

const ROLES: { value: Exclude<MemberRole, 'owner'>; label: string; hint: string }[] = [
  { value: 'editor', label: 'Editor', hint: 'Can change tasks, links and events' },
  { value: 'viewer', label: 'Viewer', hint: 'Can only look' },
];

function RoleSwitch({ member }: { member: Member }) {
  const saving = useAppStore((state) => state.savingRoles.includes(member.id));
  return (
    <div
      role="radiogroup"
      aria-label={`Role of ${member.name}`}
      aria-busy={saving}
      className="flex shrink-0 rounded-full border border-line bg-field p-0.5"
    >
      {ROLES.map((option) => {
        const on = member.role === option.value;
        return (
          <Tooltip key={option.value} content={option.hint}>
            <button
              type="button"
              role="radio"
              aria-checked={on}
              disabled={saving}
              onClick={() => {
                if (!on) void useAppStore.getState().changeMemberRole(member.id, option.value);
              }}
              className={`rounded-full px-2.5 py-0.5 text-caption font-medium transition-colors disabled:opacity-60 ${
                on ? 'bg-card text-accent-strong shadow-sm' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {option.label}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

/** Remove (owners, for someone else) or Leave (your own row): asks once more before it does. */
function RemoveButton({ member, mine }: { member: Member; mine: boolean }) {
  const saving = useAppStore((state) => state.savingRoles.includes(member.id));
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <span role="group" aria-label={mine ? 'Leave?' : `Remove ${member.name}?`} className="flex">
        <button
          type="button"
          className="btn btn-sm btn-danger"
          disabled={saving}
          onClick={() =>
            void useAppStore
              .getState()
              .removeMember(member)
              .then(() => setAsking(false))
          }
        >
          {mine ? 'Leave' : 'Remove'}
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          disabled={saving}
          onClick={() => setAsking(false)}
        >
          Keep
        </button>
      </span>
    );
  }
  return (
    <Tooltip content={mine ? 'Leave this project' : `Remove ${member.name} from the project`}>
      <button
        type="button"
        aria-label={mine ? 'Leave this project' : `Remove ${member.name}`}
        className="btn shrink-0 text-ink-muted btn-sm btn-ghost btn-icon hover:text-danger"
        disabled={saving}
        onClick={() => setAsking(true)}
      >
        <CloseIcon />
      </button>
    </Tooltip>
  );
}

/** Cancel a pending invitation (owners): asks once more before it does. */
function CancelInvitationButton({ invitation }: { invitation: Invitation }) {
  const saving = useAppStore((state) => state.savingRoles.includes(invitation.id));
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <span
        role="group"
        aria-label={`Cancel the invitation of ${invitation.email}?`}
        className="flex"
      >
        <button
          type="button"
          className="btn btn-sm btn-danger"
          disabled={saving}
          onClick={() =>
            void useAppStore
              .getState()
              .cancelInvitation(invitation)
              .then(() => setAsking(false))
          }
        >
          Cancel invite
        </button>
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          disabled={saving}
          onClick={() => setAsking(false)}
        >
          Keep
        </button>
      </span>
    );
  }
  return (
    <Tooltip content="Cancel the invitation">
      <button
        type="button"
        aria-label={`Cancel the invitation of ${invitation.email}`}
        className="btn shrink-0 text-ink-muted btn-sm btn-ghost btn-icon hover:text-danger"
        disabled={saving}
        onClick={() => setAsking(true)}
      >
        <CloseIcon />
      </button>
    </Tooltip>
  );
}

/** Who is still to sign up: an email, its role, who invited them and when. */
/** A new link for a pending invitation (owners): copied at once; the old link stops working. */
function NewLinkButton({ invitation }: { invitation: Invitation }) {
  const saving = useAppStore((state) => state.savingRoles.includes(invitation.id));
  return (
    <Tooltip content="Copy a new link (the old one stops working)">
      <button
        type="button"
        aria-label={`New invite link for ${invitation.email}`}
        className="btn shrink-0 text-ink-muted btn-sm btn-ghost btn-icon hover:text-ink"
        disabled={saving}
        onClick={() => void useAppStore.getState().renewInviteLink(invitation)}
      >
        <LinkIcon />
      </button>
    </Tooltip>
  );
}

function InvitationRow({ invitation, owner }: { invitation: Invitation; owner: boolean }) {
  const by = invitation.invitedByName ? `Invited by ${invitation.invitedByName}` : 'Invited';
  // When the row was first shown: an hour more or less on screen doesn't matter here.
  const [now] = useState(() => Date.now());
  const expired = new Date(invitation.expiresAt).getTime() <= now;
  return (
    <li className="flex items-center gap-2.5 rounded-md px-1 py-1.5 hover:bg-hover">
      {/* No account yet: an empty ring instead of the here / away dot. */}
      <span aria-hidden className="size-2 shrink-0 rounded-full border border-line-strong" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body font-medium text-ink">{invitation.email}</span>
        <span className="truncate text-caption text-ink-muted">
          {by} · {shortDayFormat.format(new Date(invitation.createdAt))} ·{' '}
          {expired ? 'link expired' : `link until ${expiresOn(invitation.expiresAt)}`}
        </span>
      </span>
      <span className="badge shrink-0 badge-sm badge-neutral">
        {invitation.role === 'owner' ? 'Owner' : invitation.role === 'editor' ? 'Editor' : 'Viewer'}
      </span>
      <Tooltip content="Joins with the invite link (signed up or in)">
        <span className="badge shrink-0 badge-sm badge-warning">Pending</span>
      </Tooltip>
      {owner && <NewLinkButton invitation={invitation} />}
      {owner && <CancelInvitationButton invitation={invitation} />}
    </li>
  );
}

export default function MembersPanel() {
  const project = useAppStore((state) =>
    state.projects.find((candidate) => candidate.id === state.selectedProjectId),
  );
  const members = useAppStore((state) =>
    state.membersOf === state.selectedProjectId ? state.members : null,
  );
  const invitations = useAppStore((state) =>
    state.membersOf === state.selectedProjectId ? state.invitations : null,
  );
  const online = useAppStore((state) => state.liveMembers);
  const me = useAppStore((state) => state.user?.id);
  const [open, setOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!project) return null;
  const owner = project.role === 'owner';

  const here = new Set(online.map((member) => member.userId));
  const load = () => {
    setFailed(false);
    void useAppStore
      .getState()
      .fetchMembers(project.id)
      // Only a failure on the project still on screen counts (a stale answer is dropped too).
      .then((ok) => {
        if (!ok && useAppStore.getState().membersOf !== project.id) setFailed(true);
      });
  };
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) load();
  };

  return (
    <>
      <Popover
        open={open}
        onOpenChange={onOpenChange}
        align="start"
        className="w-96 max-w-[calc(100vw-2rem)]"
        trigger={
          <button type="button" className="btn shrink-0 btn-secondary btn-sm">
            <UsersIcon />
            Members
            {members && <span className="text-ink-muted tabular-nums">{members.length}</span>}
          </button>
        }
      >
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate menu-label px-0">Members of “{project.name}”</span>
            {owner && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  setOpen(false);
                  setInviting(true);
                }}
              >
                <UserPlusIcon />
                Invite
              </button>
            )}
          </div>
          {members === null && failed ? (
            <div role="alert" className="flex items-center justify-between gap-2 py-2">
              <span className="text-body text-ink-muted">Couldn't load the members.</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
                Retry
              </button>
            </div>
          ) : members === null ? (
            <p className="py-2 text-body text-ink-muted">Loading…</p>
          ) : (
            <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto" aria-label="Members">
              {members.map((member) => (
                <li
                  key={member.id}
                  className="flex items-center gap-2.5 rounded-md px-1 py-1.5 hover:bg-hover"
                >
                  <Tooltip content={here.has(member.userId) ? 'Has it open now' : 'Not here now'}>
                    <span
                      aria-label={here.has(member.userId) ? 'Here now' : 'Away'}
                      className={`size-2 shrink-0 rounded-full ${here.has(member.userId) ? 'bg-accent' : 'bg-line-strong'}`}
                    />
                  </Tooltip>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body font-medium text-ink">
                      {member.name}
                      {member.userId === me && <span className="text-ink-muted"> (you)</span>}
                    </span>
                    <span className="truncate text-caption text-ink-muted">{member.email}</span>
                  </span>
                  {member.role === 'owner' ? (
                    <span className="badge shrink-0 badge-sm badge-neutral">Owner</span>
                  ) : owner ? (
                    <RoleSwitch member={member} />
                  ) : (
                    <span className="badge shrink-0 badge-sm badge-neutral">
                      {member.role === 'editor' ? 'Editor' : 'Viewer'}
                    </span>
                  )}
                  {(owner || member.userId === me) && (
                    <RemoveButton member={member} mine={member.userId === me} />
                  )}
                </li>
              ))}
            </ul>
          )}
          {invitations && invitations.length > 0 && (
            <>
              <span className="menu-label px-0 pt-1">Invited · waiting to sign up</span>
              <ul
                className="flex max-h-48 flex-col gap-1 overflow-y-auto"
                aria-label="Invited, not signed up yet"
              >
                {invitations.map((invitation) => (
                  <InvitationRow key={invitation.id} invitation={invitation} owner={owner} />
                ))}
              </ul>
            </>
          )}
          {owner && members?.length === 1 && invitations?.length === 0 && (
            <p className="text-caption text-ink-muted">
              Only you so far. Invite someone to work on it together.
            </p>
          )}
        </div>
      </Popover>
      <InviteModal project={project} open={inviting} onOpenChange={setInviting} />
    </>
  );
}
