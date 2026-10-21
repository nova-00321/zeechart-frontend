import { toast } from '../../../shared/store/toast-store';
import { shortDayFormat } from '../../../shared/utils/date-format';

// An invitation's secret link (backend: invite links, #20): whoever opens it can join the project
// with the invitation's role, once, until it expires. The app's page for it is /invite/<token>.

/** The address of the page that takes up an invite link. */
export const inviteUrl = (token: string) => `${window.location.origin}/invite/${token}`;

/** "Oct 26": when a link stops working. */
export const expiresOn = (iso: string) => shortDayFormat.format(new Date(iso));

/**
 * Copies the link and says so. Where the clipboard refuses (some browsers after a wait, or a page on
 * plain http), a toast shows the link until it is closed: it may be the only copy (only its hash is
 * kept). Resolves whether it was copied.
 */
export async function copyLink(url: string, what = 'Invite link copied'): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    toast.success(what, { description: url });
    return true;
  } catch {
    toast.info('Copy this invite link now', { description: url, duration: Infinity });
    return false;
  }
}
