import { Dialog } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';

/*
 * Modal dialog. Radix handles the focus trap, focus return, Esc, outside
 * click, scroll lock and ARIA; styles come from src/shared/theme/overlays.css.
 *
 *   <Modal
 *     trigger={<button className="btn btn-danger">Delete</button>}
 *     title="Delete task?"
 *     description="This cannot be undone."
 *     footer={
 *       <>
 *         <Modal.Close asChild><button className="btn btn-secondary">Cancel</button></Modal.Close>
 *         <button className="btn btn-danger" onClick={remove}>Delete</button>
 *       </>
 *     }
 *   />
 *
 * Use `trigger` for a self-contained dialog, or `open` + `onOpenChange` to
 * control it from state (e.g. opened from a context-menu item). With neither,
 * nothing opens it.
 */

interface ModalProps {
  /** Element that opens the modal. Must accept a ref (a <button>, ...). */
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Required: names the dialog for screen readers. */
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Action row, usually Cancel + a primary button. */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Hide the top-right close button (keep a Cancel in the footer then). */
  hideClose?: boolean;
  className?: string;
}

function Modal({
  trigger,
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideClose = false,
  className = '',
}: ModalProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay">
          <Dialog.Content
            data-size={size}
            className={`surface-dialog ${className}`}
            // Without a description there is nothing to point aria-describedby at.
            {...(description ? {} : { 'aria-describedby': undefined })}
          >
            <div className="flex flex-col gap-1 pr-8">
              <Dialog.Title className="dialog-title">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="dialog-description">
                  {description}
                </Dialog.Description>
              )}
            </div>

            {children}

            {footer && <div className="dialog-footer">{footer}</div>}

            {!hideClose && (
              <Dialog.Close
                className="absolute top-3 right-3 btn btn-sm btn-ghost btn-icon"
                aria-label="Close"
              >
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  aria-hidden
                >
                  <path d="M4 4l8 8M12 4l-8 8" />
                </svg>
              </Dialog.Close>
            )}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Closes the modal. Use `asChild` to wrap your own button. */
Modal.Close = Dialog.Close;

export default Modal;
