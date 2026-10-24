import { forgetVersions } from '../../../shared/api/core/row-versions';
import { onSessionExpired, setToken } from '../../../shared/api/core/session';
import { useAppStore } from '../../../shared/store/app-store';
import { toast, useToastStore } from '../../../shared/store/toast-store';
import { rememberSignOut } from '../auth-slice';

// Signing out (#50); signing in and up are the auth slice's (auth-slice.ts). The token lives in
// api/session.ts; who is signed in lives in the store. Signing out puts the whole store back as it
// starts (and forgets the row versions known), so the next person to sign in on this browser sees
// nothing of the last one: no data, no chart settings, no busy flags. Loads still on their way drop
// their answers (see currentSession in api/session.ts).

/** Forget the token, the user, and the data on screen. `expired`: say why. */
export function signOut(reason?: 'expired') {
  rememberSignOut(reason !== 'expired');
  setToken(null);
  // The whole store back as a freshly opened page has it: data, chart settings, busy flags, who is
  // live. A list of fields kept by hand here fell behind the store, and the rest carried over.
  useAppStore.setState(useAppStore.getInitialState(), true);
  forgetVersions();
  // The first state read the token once, when the page opened: it says nothing about now.
  useAppStore.getState().setAuth({ user: null, authStatus: 'signedOut' });
  // Its messages go too: some stay until closed (an invite link to one of its projects).
  useToastStore.setState({ toasts: [] });
  if (reason === 'expired') {
    toast.info('Your session has ended', { description: 'Sign in again to continue.' });
  }
}

// Any API call answered 401 while signed in: the token is no longer good.
onSessionExpired(() => {
  if (useAppStore.getState().authStatus === 'signedIn') signOut('expired');
});
