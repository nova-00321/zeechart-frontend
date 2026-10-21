import { useState } from 'react';
import Dropdown from '../../../shared/ui/components/Dropdown';
import { useAppStore } from '../../../shared/store/app-store';
import { InviteModal } from '../../members';
import { signOut } from '../lib/session';
import { ChevronDownIcon, UserIcon, UserPlusIcon } from '../../../shared/icons/icons';

/**
 * The signed-in user, in the board's header: who it is, Invite (for an owner of the project on
 * screen) and Sign out.
 */
export default function UserMenu() {
  const user = useAppStore((state) => state.user);
  // Only an owner may add members (the server checks too).
  const project = useAppStore((state) =>
    state.projects.find(
      (candidate) => candidate.id === state.selectedProjectId && candidate.role === 'owner',
    ),
  );
  const [inviting, setInviting] = useState(false);
  if (!user) return null;
  return (
    <>
      <Dropdown
        align="end"
        trigger={
          <button
            type="button"
            aria-label={`Account: ${user.name}`}
            className="flex items-center gap-2 rounded-full border border-line bg-field py-1 pr-2 pl-1 text-body text-ink hover:bg-hover"
          >
            <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-accent-strong [&>svg]:size-4!">
              <UserIcon />
            </span>
            <span className="max-w-40 truncate font-medium max-sm:hidden">{user.name}</span>
            <span className="text-ink-muted [&>svg]:size-3.5!">
              <ChevronDownIcon />
            </span>
          </button>
        }
      >
        {/* Who is signed in, as written (the menu's section labels are all capitals). */}
        <div className="max-w-64 px-2.5 py-1.5 text-body">
          <span className="block truncate font-semibold text-ink">{user.name}</span>
          <span className="block truncate text-caption text-ink-muted">{user.email}</span>
        </div>
        <Dropdown.Separator />
        {project && (
          <Dropdown.Item icon={<UserPlusIcon />} onSelect={() => setInviting(true)}>
            Invite to project…
          </Dropdown.Item>
        )}
        <Dropdown.Item onSelect={() => signOut()}>Sign out</Dropdown.Item>
      </Dropdown>
      {/* Outside the menu: the menu closes as the dialog opens, and must not take it along. */}
      {project && <InviteModal project={project} open={inviting} onOpenChange={setInviting} />}
    </>
  );
}
