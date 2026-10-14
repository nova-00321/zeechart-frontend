import * as authApi from '../../api/auth';
import { ApiError } from '../../api/errors';
import { forgetVersions } from '../../api/row-versions';
import { getToken, onSessionExpired, setToken } from '../../api/session';
import type { AuthUser, SignInDto, SignUpDto } from '../../api/types';
import { useAppStore } from '../../store/app-store';
import { toast, useToastStore } from '../../store/toast-store';

// Signing in, up and out (#50). The token lives in api/session.ts; who is signed in lives in the
// store (auth-store.ts). Signing out puts the whole store back as it starts (and forgets the row
// versions known), so the next person to sign in on this browser sees nothing of the last one: no
// data, no chart settings, no busy flags. Loads still on their way drop their answers (see
// currentSession in api/session.ts).

const signedIn = (token: string, user: AuthUser) => {
  chosenSignOut = false;
  setToken(token);
  useAppStore.getState().setAuth({ user, authStatus: 'signedIn' });
};

const messageOf = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) return error.message;
  console.error(error);
  return fallback;
};

/** Resolves null when signed up (and in), otherwise the message to show; 409 is `emailTaken`. */
export async function signUp(
  input: SignUpDto,
): Promise<null | { message: string; emailTaken: boolean }> {
  try {
    const { accessToken, user } = await authApi.signUp(input);
    signedIn(accessToken, user);
    return null;
  } catch (error) {
    return {
      message: messageOf(error, "Couldn't create the account. Try again."),
      emailTaken: error instanceof ApiError && error.status === 409,
    };
  }
}

/** Resolves null when signed in, otherwise the message to show. */
export async function signIn(input: SignInDto): Promise<string | null> {
  try {
    const { accessToken, user } = await authApi.signIn(input);
    signedIn(accessToken, user);
    return null;
  } catch (error) {
    return messageOf(error, "Couldn't sign in. Try again.");
  }
}

/** Forget the token, the user, and the data on screen. `expired`: say why. */
/**
 * Whether the last sign-out was asked for (Sign out), not a session that ended: then there is no
 * page to come back to (the next person to sign in starts at the board, not on this one's project).
 */
let chosenSignOut = false;
export const signedOutByChoice = () => chosenSignOut;

export function signOut(reason?: 'expired') {
  chosenSignOut = reason !== 'expired';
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

/** On start: check a stored token with the server. Called once from App. */
export async function restoreSession() {
  if (!getToken()) {
    useAppStore.getState().setAuth({ user: null, authStatus: 'signedOut' });
    return;
  }
  useAppStore.getState().setAuth({ user: null, authStatus: 'checking' });
  try {
    const user = await authApi.me();
    useAppStore.getState().setAuth({ user, authStatus: 'signedIn' });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      // No longer good (expired, or the account is gone): quietly signed out.
      setToken(null);
      useAppStore.getState().setAuth({ user: null, authStatus: 'signedOut' });
    } else {
      // The server could not be asked: keep the token, and let the page offer to try again.
      useAppStore.getState().setAuth({ user: null, authStatus: 'unreachable' });
    }
  }
}

// Any API call answered 401 while signed in: the token is no longer good.
onSessionExpired(() => {
  if (useAppStore.getState().authStatus === 'signedIn') signOut('expired');
});
