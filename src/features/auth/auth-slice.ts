import { type StateCreator } from 'zustand';
import * as authApi from '../../api/auth';
import { ApiError } from '../../api/errors';
import { getToken, setToken } from '../../api/session';
import type { AuthUser, SignInDto, SignUpDto } from '../../api/types';

/**
 * Where the sign-in stands:
 * - `checking`: a token was stored and is being checked with the server (on start).
 * - `signedIn` / `signedOut`.
 * - `unreachable`: a token is stored but the server could not be asked; it is kept, to retry.
 */
export type AuthStatus = 'checking' | 'signedIn' | 'signedOut' | 'unreachable';

export interface AuthSlice {
  user: AuthUser | null;
  authStatus: AuthStatus;
  /** Set here when signing in, and by features/auth/session.ts when signing out. */
  setAuth: (state: { user: AuthUser | null; authStatus: AuthStatus }) => void;
  /** Resolves null when signed up (and in), otherwise the message to show; 409 is `emailTaken`. */
  signUp: (input: SignUpDto) => Promise<null | { message: string; emailTaken: boolean }>;
  /** Resolves null when signed in, otherwise the message to show. */
  signIn: (input: SignInDto) => Promise<string | null>;
  /** On start (and "Try again" when the server couldn't be asked): check a stored token. */
  restoreSession: () => Promise<void>;
  /**
   * Ask the server whether the session still holds (live-sync, after the server refused or closed
   * its connection). Resolves false when it doesn't, or the server couldn't be asked; a 401 also
   * signs out, as any API call's does (session.ts).
   */
  checkSession: () => Promise<boolean>;
}

/**
 * Whether the last sign-out was asked for (Sign out), not a session that ended: then there is no
 * page to come back to (the next person to sign in starts at the board, not on this one's project).
 */
let chosenSignOut = false;
export const signedOutByChoice = () => chosenSignOut;
/** Signing out (session.ts): whether it was asked for. */
export const rememberSignOut = (chosen: boolean) => {
  chosenSignOut = chosen;
};

const messageOf = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) return error.message;
  console.error(error);
  return fallback;
};

export const createAuthSlice: StateCreator<AuthSlice> = (set) => {
  const signedIn = (token: string, user: AuthUser) => {
    chosenSignOut = false;
    setToken(token);
    set({ user, authStatus: 'signedIn' });
  };

  return {
    user: null,
    // With a stored token the app starts by checking it (restoreSession).
    authStatus: getToken() ? 'checking' : 'signedOut',
    setAuth: (state) => set(state),

    signUp: async (input) => {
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
    },

    signIn: async (input) => {
      try {
        const { accessToken, user } = await authApi.signIn(input);
        signedIn(accessToken, user);
        return null;
      } catch (error) {
        return messageOf(error, "Couldn't sign in. Try again.");
      }
    },

    restoreSession: async () => {
      if (!getToken()) {
        set({ user: null, authStatus: 'signedOut' });
        return;
      }
      set({ user: null, authStatus: 'checking' });
      try {
        const user = await authApi.me();
        set({ user, authStatus: 'signedIn' });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          // No longer good (expired, or the account is gone): quietly signed out.
          setToken(null);
          set({ user: null, authStatus: 'signedOut' });
        } else {
          // The server could not be asked: keep the token, and let the page offer to try again.
          set({ user: null, authStatus: 'unreachable' });
        }
      }
    },

    checkSession: () =>
      authApi.me().then(
        () => true,
        () => false,
      ),
  };
};
