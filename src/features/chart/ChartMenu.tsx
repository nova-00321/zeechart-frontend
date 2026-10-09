import { DropdownMenu } from 'radix-ui';
import type { ReactNode } from 'react';
import { CopyIcon, EditIcon, GroupIcon, PlusIcon, TrashIcon } from '../../components/icons/icons';

// The chart's right-click menu. The chart is a canvas, so there is no element under the pointer
// to hang a menu on: the menu is opened by the page (on a bar, a row of the list, or empty grid)
// and drawn at the pointer, anchored to an invisible point there. It looks and works like the
// other menus (the same classes, keyboard, Esc and click-outside to close).

export type ChartMenuState =
  | { kind: 'task'; x: number; y: number; taskId: string }
  | { kind: 'blank'; x: number; y: number; day: string };

/** A diamond, for "New milestone" (the chart draws a milestone as one). */
function DiamondIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M8 2.5 13.5 8 8 13.5 2.5 8Z" strokeLinejoin="round" />
    </svg>
  );
}

function Item({
  icon,
  danger,
  onSelect,
  children,
}: {
  icon: ReactNode;
  danger?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className={danger ? 'menu-item menu-item-danger' : 'menu-item'}
    >
      {icon}
      {children}
    </DropdownMenu.Item>
  );
}

export default function ChartMenu({
  menu,
  onClose,
  onEdit,
  onDuplicate,
  onGroup,
  onDelete,
  onCreate,
}: {
  menu: ChartMenuState | null;
  onClose: () => void;
  onEdit: (taskId: string) => void;
  onDuplicate: (taskId: string) => void;
  onGroup: (taskId: string) => void;
  onDelete: (taskId: string) => void;
  onCreate: (kind: 'task' | 'milestone' | 'group', day: string) => void;
}) {
  return (
    <DropdownMenu.Root open={menu !== null} onOpenChange={(open) => !open && onClose()}>
      <DropdownMenu.Trigger asChild>
        <span
          aria-hidden
          className="pointer-events-none fixed size-0"
          style={{ left: menu?.x ?? 0, top: menu?.y ?? 0 }}
        />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          side="bottom"
          sideOffset={2}
          collisionPadding={8}
          className="surface-menu"
          // The menu is opened by a right-click, not by focusing a button: put focus in it as usual,
          // and give it back to the page (not to the invisible anchor) when it closes.
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          {menu?.kind === 'task' && (
            <>
              <Item icon={<EditIcon />} onSelect={() => onEdit(menu.taskId)}>
                Edit Task
              </Item>
              <Item icon={<CopyIcon />} onSelect={() => onDuplicate(menu.taskId)}>
                Duplicate task
              </Item>
              <Item icon={<GroupIcon />} onSelect={() => onGroup(menu.taskId)}>
                Group task
              </Item>
              <DropdownMenu.Separator className="menu-separator" />
              <Item danger icon={<TrashIcon />} onSelect={() => onDelete(menu.taskId)}>
                Delete
              </Item>
            </>
          )}
          {menu?.kind === 'blank' && (
            <>
              <Item icon={<PlusIcon />} onSelect={() => onCreate('task', menu.day)}>
                New task here
              </Item>
              <Item icon={<DiamondIcon />} onSelect={() => onCreate('milestone', menu.day)}>
                New milestone here
              </Item>
              <Item icon={<GroupIcon />} onSelect={() => onCreate('group', menu.day)}>
                New group here
              </Item>
            </>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
