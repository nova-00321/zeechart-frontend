import { DropdownMenu } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';

/*
 * Dropdown menu. Radix handles focus, arrow keys, typeahead, Esc, outside
 * click and ARIA; styles come from src/shared/theme/overlays.css.
 *
 *   <Dropdown trigger={<button className="btn btn-secondary">Export</button>}>
 *     <Dropdown.Label>Format</Dropdown.Label>
 *     <Dropdown.Item onSelect={exportPng}>PNG</Dropdown.Item>
 *     <Dropdown.Separator />
 *     <Dropdown.Item danger onSelect={remove}>Delete</Dropdown.Item>
 *   </Dropdown>
 *
 * `trigger` must be a single element that accepts a ref (a <button>, or a
 * component that forwards one); Radix attaches open/close behavior to it.
 */

interface DropdownProps {
  trigger: ReactElement;
  children: ReactNode;
  /** Horizontal alignment of the menu against the trigger. */
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  /** Controlled open state (optional). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

function Dropdown({
  trigger,
  children,
  align = 'start',
  side = 'bottom',
  open,
  onOpenChange,
  className = '',
}: DropdownProps) {
  return (
    <DropdownMenu.Root open={open} onOpenChange={onOpenChange}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          side={side}
          sideOffset={4}
          collisionPadding={8}
          className={`surface-menu ${className}`}
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

interface ItemProps {
  children: ReactNode;
  onSelect?: () => void;
  /** Destructive action: red text and highlight. */
  danger?: boolean;
  disabled?: boolean;
  /** Keyboard shortcut hint shown on the right, e.g. "Ctrl+S". */
  shortcut?: string;
  /** Leading icon. */
  icon?: ReactNode;
}

function Item({ children, onSelect, danger = false, disabled, shortcut, icon }: ItemProps) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      disabled={disabled}
      className={danger ? 'menu-item menu-item-danger' : 'menu-item'}
    >
      {icon}
      {children}
      {shortcut && <span className="menu-shortcut">{shortcut}</span>}
    </DropdownMenu.Item>
  );
}

interface CheckboxItemProps {
  children: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
}

/** On/off option, e.g. "Show weekends". The menu stays open after a click. */
function CheckboxItem({ children, checked, onCheckedChange, disabled }: CheckboxItemProps) {
  return (
    <DropdownMenu.CheckboxItem
      checked={checked}
      onCheckedChange={(value) => onCheckedChange(value === true)}
      disabled={disabled}
      // Keep the menu open so several options can be toggled in a row.
      onSelect={(event) => event.preventDefault()}
      className="menu-item pl-7"
    >
      <DropdownMenu.ItemIndicator className="absolute left-2 inline-flex text-accent-strong">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </DropdownMenu.ItemIndicator>
      {children}
    </DropdownMenu.CheckboxItem>
  );
}

function Separator() {
  return <DropdownMenu.Separator className="menu-separator" />;
}

function Label({ children }: { children: ReactNode }) {
  return <DropdownMenu.Label className="menu-label">{children}</DropdownMenu.Label>;
}

Dropdown.Item = Item;
Dropdown.CheckboxItem = CheckboxItem;
Dropdown.Separator = Separator;
Dropdown.Label = Label;

export default Dropdown;
