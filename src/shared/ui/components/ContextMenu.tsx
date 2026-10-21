import { ContextMenu as RadixContextMenu } from 'radix-ui';
import type { ReactNode } from 'react';

/*
 * Right-click menu (long-press on touch). Same look and keyboard behavior as
 * Dropdown: the menu classes in src/shared/theme/overlays.css are shared.
 *
 *   <ContextMenu menu={
 *     <>
 *       <ContextMenu.Item onSelect={rename}>Rename</ContextMenu.Item>
 *       <ContextMenu.Separator />
 *       <ContextMenu.Item danger onSelect={remove}>Delete</ContextMenu.Item>
 *     </>
 *   }>
 *     <div className="task-row">…right-click me…</div>
 *   </ContextMenu>
 *
 * `children` is rendered inside a <span> that listens for right-click. A span
 * is inline, so pass areaClassName="block" (or a size) for a block-level area.
 */

interface ContextMenuProps {
  /** The menu items. */
  menu: ReactNode;
  /** The area that opens the menu on right-click. */
  children: ReactNode;
  /** Classes for the right-click area wrapper. */
  areaClassName?: string;
  /** Classes for the menu panel. */
  className?: string;
  /** Don't open the menu (e.g. while editing). */
  disabled?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function ContextMenu({
  menu,
  children,
  areaClassName,
  className = '',
  disabled,
  onOpenChange,
}: ContextMenuProps) {
  return (
    <RadixContextMenu.Root onOpenChange={onOpenChange}>
      <RadixContextMenu.Trigger disabled={disabled} className={areaClassName}>
        {children}
      </RadixContextMenu.Trigger>
      <RadixContextMenu.Portal>
        <RadixContextMenu.Content collisionPadding={8} className={`surface-menu ${className}`}>
          {menu}
        </RadixContextMenu.Content>
      </RadixContextMenu.Portal>
    </RadixContextMenu.Root>
  );
}

interface ItemProps {
  children: ReactNode;
  onSelect?: () => void;
  /** Destructive action: red text and highlight. */
  danger?: boolean;
  disabled?: boolean;
  /** Keyboard shortcut hint shown on the right, e.g. "Del". */
  shortcut?: string;
  icon?: ReactNode;
}

function Item({ children, onSelect, danger = false, disabled, shortcut, icon }: ItemProps) {
  return (
    <RadixContextMenu.Item
      onSelect={onSelect}
      disabled={disabled}
      className={danger ? 'menu-item menu-item-danger' : 'menu-item'}
    >
      {icon}
      {children}
      {shortcut && <span className="menu-shortcut">{shortcut}</span>}
    </RadixContextMenu.Item>
  );
}

interface CheckboxItemProps {
  children: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}

/** On/off option. The menu stays open after a click. */
function CheckboxItem({ children, checked, onCheckedChange, disabled }: CheckboxItemProps) {
  return (
    <RadixContextMenu.CheckboxItem
      checked={checked}
      onCheckedChange={(value) => onCheckedChange(value === true)}
      disabled={disabled}
      onSelect={(event) => event.preventDefault()}
      className="menu-item pl-7"
    >
      <RadixContextMenu.ItemIndicator className="absolute left-2 inline-flex text-accent-strong">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </RadixContextMenu.ItemIndicator>
      {children}
    </RadixContextMenu.CheckboxItem>
  );
}

function Separator() {
  return <RadixContextMenu.Separator className="menu-separator" />;
}

function Label({ children }: { children: ReactNode }) {
  return <RadixContextMenu.Label className="menu-label">{children}</RadixContextMenu.Label>;
}

ContextMenu.Item = Item;
ContextMenu.CheckboxItem = CheckboxItem;
ContextMenu.Separator = Separator;
ContextMenu.Label = Label;

export default ContextMenu;
