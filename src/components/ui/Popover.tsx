import { Popover as RadixPopover } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';

/*
 * Popover: a small floating panel opened by a button, for quick choices (a color, a priority).
 * Radix handles focus, Esc, outside click and ARIA; the panel uses `surface-popover`.
 * (For a list of actions use Dropdown; for a full form use Modal.)
 *
 *   <Popover trigger={<button aria-label="Change color">…</button>} open={open} onOpenChange={setOpen}>
 *     <ColorPalette … />
 *   </Popover>
 *
 * `trigger` must be a single element that accepts a ref (a <button>).
 */

interface PopoverProps {
  trigger: ReactElement;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  className?: string;
}

export default function Popover({
  trigger,
  children,
  open,
  onOpenChange,
  align = 'start',
  side = 'bottom',
  className = '',
}: PopoverProps) {
  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      <RadixPopover.Trigger asChild>{trigger}</RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align={align}
          side={side}
          sideOffset={4}
          collisionPadding={8}
          className={`surface-popover ${className}`}
        >
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
