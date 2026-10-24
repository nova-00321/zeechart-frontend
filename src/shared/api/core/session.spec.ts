import { describe, expect, it, vi } from 'vitest';
import type * as Client from './client';
import type * as Session from './session';
import { answerRequests, json, memoryStorage } from '../../test/helpers';

// The sign-in token: kept across reloads, put on every request but sign-in and sign-up, and a 401
// to a request that carried it ends the session. Each test loads the module fresh (a page load).

/** A fresh page load with this storage; the server answers `status` to everything. */
const load = async (
  storage: Partial<Storage> = memoryStorage(),
  status = 200,
): Promise<{
  session: typeof Session;
  api: (typeof Client)['api'];
  sent: ReturnType<typeof answerRequests>;
}> => {
  vi.resetModules();
  vi.stubGlobal('localStorage', storage);
  const sent = answerRequests(() => json({}, status));
  const session = await import('./session');
  const { api } = await import('./client');
  return { session, api, sent };
};

/** Storage that refuses everything (a private window, blocked site data). */
const refusing = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
  removeItem: () => {
    throw new Error('denied');
  },
};

describe('the token across reloads', () => {
  it('is read from storage when the page loads', async () => {
    const { session } = await load(memoryStorage({ 'zeechart-token': 'kept' }));
    expect(session.getToken()).toBe('kept');
  });

  it('is stored on sign-in and removed on sign-out', async () => {
    const items: Record<string, string> = {};
    const { session } = await load(memoryStorage(items));
    session.setToken('mine');
    expect(items['zeechart-token']).toBe('mine');
    session.setToken(null);
    expect(items['zeechart-token']).toBeUndefined();
  });

  it("signing out leaves another tab's sign-in in storage (storage is shared between tabs)", async () => {
    const items: Record<string, string> = {};
    const { session } = await load(memoryStorage(items));
    session.setToken('mine');
    items['zeechart-token'] = 'another tab signed in since';

    session.setToken(null);

    expect(items['zeechart-token']).toBe('another tab signed in since');
    expect(session.getToken()).toBeNull();
  });

  it('works without storage (private window): signed in until the page is reloaded', async () => {
    const { session } = await load(refusing);
    expect(session.getToken()).toBeNull();
    expect(() => session.setToken('mine')).not.toThrow();
    expect(session.getToken()).toBe('mine');
  });
});

describe('the session count (a load from another session drops its answer)', () => {
  it('moves when the token changes, not when the same one is set again', async () => {
    const { session } = await load();
    const start = session.currentSession();
    session.setToken('a');
    session.setToken('a');
    expect(session.currentSession()).toBe(start + 1);
    session.setToken('b');
    session.setToken(null);
    expect(session.currentSession()).toBe(start + 3);
  });
});

describe('the token on requests', () => {
  it('goes on every request, but never on signing in or up', async () => {
    const { session, api, sent } = await load();
    session.setToken('mine');
    await api.GET('/projects');
    await api.POST('/auth/signin', { body: { email: 'a@example.com', password: 'x' } });
    await api.POST('/auth/signup', {
      body: { name: 'A', email: 'a@example.com', password: 'pass-word-1' },
    });
    expect(sent.map((request) => [request.path, request.authorization])).toEqual([
      ['/projects', 'Bearer mine'],
      ['/auth/signin', null],
      ['/auth/signup', null],
    ]);
  });

  it('a 401 to a request that carried it ends the session; a wrong password does not', async () => {
    const { session, api } = await load(memoryStorage(), 401);
    const ended = vi.fn();
    session.onSessionExpired(ended);

    await api.POST('/auth/signin', { body: { email: 'a@example.com', password: 'wrong' } });
    expect(ended).not.toHaveBeenCalled();

    session.setToken('stale');
    await api.GET('/projects');
    expect(ended).toHaveBeenCalledTimes(1);
  });
});
