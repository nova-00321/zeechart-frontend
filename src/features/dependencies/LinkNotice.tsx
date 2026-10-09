import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from '../../components/icons/icons';

export interface LinkNoticeState {
  /** What was attempted, as a short sentence start: "Link not created." */
  title: string;
  /** Why it was refused, in the server's words. */
  message: string;
  /** Where the attempt happened (the drop point, or the link's control), in pixels on screen. */
  x: number;
  y: number;
}

const WIDTH = 288;
const SHOW_FOR_MS = 1500;

// A message placed next to the link that was refused, so it is seen where the user is looking and
// not in a corner. It goes by itself after 1.5 seconds, or sooner on Escape, on its close button, or
// when the next attempt replaces it.
export default function LinkNotice({
  notice,
  onClose,
}: {
  notice: LinkNoticeState;
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onClose, SHOW_FOR_MS);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [notice, onClose]);

  return createPortal(
    <div
      role="alert"
      className="fixed z-[3500] flex items-start gap-2 rounded-lg border border-danger bg-danger-soft p-2.5 text-body text-danger shadow-card"
      style={{
        width: WIDTH,
        left: Math.max(8, Math.min(notice.x + 12, window.innerWidth - WIDTH - 8)),
        top: Math.max(8, Math.min(notice.y + 12, window.innerHeight - 120)),
      }}
    >
      <p className="flex-1">
        <span className="font-semibold">{notice.title} </span>
        {notice.message}
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        className="grid size-5 shrink-0 place-items-center rounded hover:bg-danger/10 [&>svg]:size-3"
        onClick={onClose}
      >
        <CloseIcon />
      </button>
    </div>,
    document.body,
  );
}
