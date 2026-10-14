import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ProjectsApi from '../../api/projects';
import type { useAppStore } from '../../store/app-store';

// Project lists that land out of order: an older list must not take back a project just made.

const pending: ((value: unknown) => void)[] = [];
const answer = async (index: number, value: unknown) => {
  pending[index]!(value);
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

vi.mock('../../api/projects', async (original) => ({
  ...(await original<typeof ProjectsApi>()),
  listProjects: vi.fn(() => new Promise((resolve) => pending.push(resolve))),
}));

const project = (id: string) => ({ id, name: id, role: 'owner', archived: false });

let store: typeof useAppStore;

beforeAll(async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  store = (await import('../../store/app-store')).useAppStore;
});

beforeEach(() => {
  pending.length = 0;
  store.setState(store.getInitialState(), true);
});

describe('project list answers that land out of order', () => {
  it('a list from before a project was made, landing last, neither drops it nor leaves it', async () => {
    void store.getState().fetchProjects(); // on start, still on its way
    // Meanwhile a project is made and opened, and the list is loaded again.
    store.setState({ selectedProjectId: 'new' });
    void store.getState().loadProjectsNow();
    await answer(1, [project('old'), project('new')]);
    expect(store.getState().status).toBe('ready');
    await answer(0, [project('old')]);

    expect(store.getState().projects.map((p) => p.id)).toEqual(['old', 'new']);
    expect(store.getState().selectedProjectId).toBe('new');
    expect(store.getState().status).toBe('ready');
  });
});
