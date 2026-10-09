import Dropdown from '../../components/ui/Dropdown';
import { useAppStore } from '../../store/app-store';
import { signOut } from './session';
import { ChevronDownIcon, UserIcon } from '../../components/icons/icons';

/** The signed-in user, in the board's header: who it is, and Sign out. */
export default function UserMenu() {
  const user = useAppStore((state) => state.user);
  if (!user) return null;
  return (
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
      <Dropdown.Item onSelect={() => signOut()}>Sign out</Dropdown.Item>
    </Dropdown>
  );
}
