import { Tooltip as RadixTooltip } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';

/*
 * Tooltip: a short text label shown on hover and keyboard focus. Radix wires
 * aria-describedby, Esc to dismiss, and keeps it open while the pointer moves
 * onto it. Styles come from src/shared/theme/overlays.css.
 *
 *   <Tooltip content="Delete task">
 *     <button className="btn btn-ghost btn-icon" aria-label="Delete task"><TrashIcon /></button>
 *   </Tooltip>
 *
 * `children` must be a single element that accepts a ref. Tooltips are for
 * supplementary hints only: never put essential info or interactive content
 * in one, and keep an aria-label on icon-only buttons (the tooltip is not
 * their accessible name).
 *
 * Wrap the app once in <Tooltip.Provider> so moving between tooltips skips the
 * delay. Without it each tooltip still works on its own.
 */

interface TooltipProps {
  content: ReactNode;
  children: ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  /** Milliseconds before showing on hover. */
  delayDuration?: number;
  /** Don't show (e.g. when the label is already visible). */
  disabled?: boolean;
  className?: string;
}

function Tooltip({
  content,
  children,
  side = 'top',
  align = 'center',
  delayDuration = 0,
  disabled = false,
  className = '',
}: TooltipProps) {
  if (disabled || !content) return children;

  return (
    <RadixTooltip.Provider delayDuration={delayDuration}>
      <RadixTooltip.Root>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            side={side}
            align={align}
            sideOffset={6}
            collisionPadding={8}
            className={`surface-tooltip ${className}`}
          >
            {content}
            <RadixTooltip.Arrow className="tooltip-arrow" width={10} height={5} />
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}

/** App-level provider: shared delay so hopping between tooltips feels instant. */
Tooltip.Provider = RadixTooltip.Provider;

export default Tooltip;
