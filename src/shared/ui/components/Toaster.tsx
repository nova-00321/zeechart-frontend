import { Toast } from 'radix-ui';
import { useToastStore, type ToastVariant } from '../../store/toast-store';

/*
 * Renders the toast queue. Mount it once, near the app root; trigger toasts with
 * `toast.success / error / warning / info` from src/shared/store/toast-store.ts.
 *
 * Radix handles the live-region announcement (errors interrupt, the rest wait their turn),
 * pausing the timer on hover or focus, swipe-to-dismiss, Esc, and F8 to jump to the stack.
 * Each toast says what happened in words and an icon, never in color alone.
 */

const icons: Record<ToastVariant, string> = {
  success: 'M3.5 8.5l3 3 6-7',
  error: 'M5.5 5.5l5 5M10.5 5.5l-5 5',
  warning: 'M8 4.5V8.5M8 11h.01',
  info: 'M8 7.25V11.5M8 4.75h.01',
};

function VariantIcon({ variant }: { variant: ToastVariant }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="mt-0.5 size-4 shrink-0"
    >
      {variant !== 'success' && <circle cx="8" cy="8" r="6.5" />}
      <path d={icons[variant]} />
    </svg>
  );
}

export default function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  return (
    <Toast.Provider swipeDirection="right" label="Notifications">
      {toasts.map((item) => (
        <Toast.Root
          key={item.id}
          open={item.open}
          onOpenChange={(open) => {
            if (!open) dismiss(item.id);
          }}
          duration={item.duration}
          // Errors interrupt screen readers; confirmations wait politely.
          type={item.variant === 'error' ? 'foreground' : 'background'}
          data-variant={item.variant}
          className="surface-toast"
        >
          <VariantIcon variant={item.variant} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Toast.Title className="toast-title">{item.title}</Toast.Title>
            {item.description && (
              <Toast.Description className="toast-description">
                {item.description}
              </Toast.Description>
            )}
            {item.action && (
              <Toast.Action
                altText={`${item.action.label}: ${item.title}`}
                className="mt-1.5 btn self-start btn-secondary btn-sm"
                onClick={item.action.onClick}
              >
                {item.action.label}
              </Toast.Action>
            )}
          </div>
          <Toast.Close className="-mt-1 -mr-1.5 btn btn-sm btn-ghost btn-icon" aria-label="Dismiss">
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
          </Toast.Close>
        </Toast.Root>
      ))}
      <Toast.Viewport className="toast-viewport" />
    </Toast.Provider>
  );
}
