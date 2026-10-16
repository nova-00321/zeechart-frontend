import { afterEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../../test/helpers';

// Signing in and up, and checking a stored sign-in, through the auth slice (#71): what the sign-in
// pages, the app's start and live-sync now call instead of the API.

const api = vi.hoisted(() => ({ signIn: vi.fn(), signUp: vi.fn(), me: vi.fn() }));
vi.mock('../../api/auth', () => api);

const USER = { id: 'u1', name: 'Ann', email: 'ann@example.com' };

/** A fresh page: its store, token and errors, with `items` stored in localStorage. */
const load = async (items: Record<string, string> = {}) => {
  vi.resetModules();
  vi.stubGlobal('localStorage', memoryStorage(items));
  const { useAppStore } = await import('../../store/app-store');
  const session = await import('../../api/session');
  const { ApiError } = await import('../../api/errors');
  const auth = await import('./auth-slice');
  return { useAppStore, session, ApiError, auth };
};

afterEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  vi.unstubAllGlobals();
});

describe('signIn / signUp', () => {
  it('signed in: token kept, user and status set, and a later sign-out is no longer "by choice"', async () => {
    const { useAppStore, session, auth } = await load();
    auth.rememberSignOut(true);
    api.signIn.mockResolvedValueOnce({ accessToken: 'tok', user: USER });

    expect(await useAppStore.getState().signIn({ email: USER.email, password: 'pw' })).toBeNull();
    expect(session.getToken()).toBe('tok');
    expect(useAppStore.getState()).toMatchObject({ user: USER, authStatus: 'signedIn' });
    expect(auth.signedOutByChoice()).toBe(false);
  });

  it('sign-in refused: the server’s message, still signed out', async () => {
    const { useAppStore, session, ApiError } = await load();
    api.signIn.mockRejectedValueOnce(new ApiError('Wrong email or password', 401));

    expect(await useAppStore.getState().signIn({ email: 'x', password: 'y' })).toBe(
      'Wrong email or password',
    );
    expect(session.getToken()).toBeNull();
    expect(useAppStore.getState().authStatus).toBe('signedOut');
  });

  it('sign-up with an email taken (409): said so, for the field', async () => {
    const { useAppStore, ApiError } = await load();
    api.signUp.mockRejectedValueOnce(new ApiError('That email is taken', 409));

    expect(
      await useAppStore.getState().signUp({ name: 'A', email: USER.email, password: 'pw' }),
    ).toEqual({ message: 'That email is taken', emailTaken: true });
  });
});

describe('restoreSession', () => {
  it('a stored token that still holds: signed in', async () => {
    const { useAppStore } = await load({ 'zeechart-token': 'tok' });
    api.me.mockResolvedValueOnce(USER);

    await useAppStore.getState().restoreSession();
    expect(useAppStore.getState()).toMatchObject({ user: USER, authStatus: 'signedIn' });
  });

  it('no longer good (401): the token is forgotten, quietly signed out', async () => {
    const { useAppStore, session, ApiError } = await load({ 'zeechart-token': 'tok' });
    api.me.mockRejectedValueOnce(new ApiError('Sign in again', 401));

    await useAppStore.getState().restoreSession();
    expect(session.getToken()).toBeNull();
    expect(useAppStore.getState().authStatus).toBe('signedOut');
  });

  it('the server could not be asked: the token is kept, to try again', async () => {
    const { useAppStore, session } = await load({ 'zeechart-token': 'tok' });
    api.me.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await useAppStore.getState().restoreSession();
    expect(session.getToken()).toBe('tok');
    expect(useAppStore.getState().authStatus).toBe('unreachable');
  });
});

describe('checkSession (live-sync)', () => {
  it('true while the session holds, false when it does not', async () => {
    const { useAppStore, ApiError } = await load({ 'zeechart-token': 'tok' });
    api.me.mockResolvedValueOnce(USER);
    expect(await useAppStore.getState().checkSession()).toBe(true);

    api.me.mockRejectedValueOnce(new ApiError('Sign in again', 401));
    expect(await useAppStore.getState().checkSession()).toBe(false);
  });
});
