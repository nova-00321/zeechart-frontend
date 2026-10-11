import { useState } from 'react';
import type { Member, MemberRole } from '../../api/types';
import { UserPlusIcon, UsersIcon } from '../../components/icons/icons';
import Popover from '../../components/ui/Popover';
import Tooltip from '../../components/ui/Tooltip';
import { useAppStore } from '../../store/app-store';
import InviteModal from './InviteModal';

// The owner's view of who is in the project on screen, beside the toolbar's "Here" chips: everyone
// invited, whether they have it open now, and a switch for each one's role (Editor: may change
// tasks, links and events; Viewer: may only look). Owners are shown as such and have no switch.
// The list loads when the panel opens and follows changes live (see live-sync).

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

export default function MembersPanel() {
  const project = useAppStore((state) =>
    state.projects.find(
      (candidate) => candidate.id === state.selectedProjectId && candidate.role === 'owner',
    ),
  );
  const members = useAppStore((state) =>
    state.membersOf === state.selectedProjectId ? state.members : null,
  );
  const online = useAppStore((state) => state.liveMembers);
  const me = useAppStore((state) => state.user?.id);
  const [open, setOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  if (!project) return null;

  const here = new Set(online.map((member) => member.userId));
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void useAppStore.getState().fetchMembers(project.id);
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
            <span className="menu-label px-0">Members of “{project.name}”</span>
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
          </div>
          {members === null ? (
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
                  ) : (
                    <RoleSwitch member={member} />
                  )}
                </li>
              ))}
            </ul>
          )}
          {members?.length === 1 && (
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
