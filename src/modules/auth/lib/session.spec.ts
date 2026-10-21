import { afterEach, describe, expect, it, vi } from 'vitest';

// Signing out must leave nothing of the account behind for the next person on this browser: every
// field of the store goes back to how a freshly opened page has it. Checked field by field over
// the whole store, so a field added later is checked too.

/** localStorage, which Node lacks: the token is read from it when api/session.ts loads. */
const memoryStorage = (items: Record<string, string> = {}) => ({
  getItem: (key: string) => items[key] ?? null,
  setItem: (key: string, value: string) => void (items[key] = value),
  removeItem: (key: string) => void delete items[key],
});

/** The store and signOut, loaded fresh (each page load starts from its own store). */
const load = async (storage = memoryStorage()) => {
  vi.resetModules();
  vi.stubGlobal('localStorage', storage);
  const { useAppStore } = await import('../../../shared/store/app-store');
  const { signOut } = await import('./session');
  return { useAppStore, signOut };
};

/** The same, with the messages (toasts) of this page load. */
const loadWithToasts = async () => {
  const loaded = await load();
  const { useToastStore, toast } = await import('../../../shared/store/toast-store');
  return { ...loaded, useToastStore, toast };
};

afterEach(() => vi.unstubAllGlobals());

describe('signOut', () => {
  it('puts every field of the store back as it starts, whatever the last account left', async () => {
    const { useAppStore, signOut } = await load();
    const initial = useAppStore.getInitialState() as unknown as Record<string, unknown>;
    const fields = Object.keys(initial).filter((key) => typeof initial[key] !== 'function');
    // Every field changed, as a long session of another account would leave it.
    useAppStore.setState(
      Object.fromEntries(fields.map((key) => [key, `left by the last account: ${key}`])),
    );

    signOut();

    const now = useAppStore.getState() as unknown as Record<string, unknown>;
    for (const key of fields) {
      const expected = key === 'authStatus' ? 'signedOut' : initial[key];
      expect(now[key], key).toEqual(expected);
    }
    // The store still works after it: its actions are back too.
    expect(typeof useAppStore.getState().setAuth).toBe('function');
  });

  it('leaves none of the chart settings, busy flags or live members the client named', async () => {
    const { useAppStore, signOut } = await load();
    useAppStore.setState({
      zoom: 2.4,
      visibleRange: { startTime: '2026-01-01T00:00:00Z', endTime: '2026-12-31T00:00:00Z' },
      halfRows: true,
      snapEnabled: false,
      showEvents: false,
      creating: true,
      archiving: true,
      renaming: true,
      deleting: true,
      taskCreating: true,
      tasksBusy: true,
      liveMembers: [{ id: 'm1', userId: 'u1', name: 'Someone else' }],
      liveSharing: false,
    });

    signOut();

    const initial = useAppStore.getInitialState();
    expect(useAppStore.getState()).toMatchObject({
      zoom: initial.zoom,
      visibleRange: null,
      halfRows: false,
      snapEnabled: true,
      showEvents: true,
      creating: false,
      archiving: false,
      renaming: false,
      deleting: false,
      taskCreating: false,
      tasksBusy: false,
      liveMembers: [],
      liveSharing: true,
    });
  });

  it("closes the last account's messages, even one that stays until closed (an invite link)", async () => {
    const { signOut, useToastStore, toast } = await loadWithToasts();
    toast.info('Copy this invite link now', {
      description: 'https://zeechart.app/invite/secret-token',
      duration: Infinity,
    });
    toast.error('Couldn’t save “Their task”');

    signOut();

    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it('a session that ended still says so, and only that', async () => {
    const { signOut, useToastStore, toast } = await loadWithToasts();
    toast.info('Copy this invite link now', { duration: Infinity });

    signOut('expired');

    expect(useToastStore.getState().toasts.map((item) => item.title)).toEqual([
      'Your session has ended',
    ]);
  });

  it('is signed out afterwards, even when the page opened with a token (its first state said checking)', async () => {
    const { useAppStore, signOut } = await load(memoryStorage({ 'zeechart-token': 'a-token' }));
    expect(useAppStore.getInitialState().authStatus).toBe('checking');

    signOut();

    expect(useAppStore.getState()).toMatchObject({ user: null, authStatus: 'signedOut' });
  });
});
