import { type StateCreator } from 'zustand';
import { getToken } from '../../api/session';
import type { AuthUser } from '../../api/types';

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
  /** Set by features/auth/session.ts, which does the signing in and out. */
  setAuth: (state: { user: AuthUser | null; authStatus: AuthStatus }) => void;
}

export const createAuthSlice: StateCreator<AuthSlice> = (set) => ({
  user: null,
  // With a stored token the app starts by checking it (features/auth/session.ts restoreSession).
  authStatus: getToken() ? 'checking' : 'signedOut',
  setAuth: (state) => set(state),
});
