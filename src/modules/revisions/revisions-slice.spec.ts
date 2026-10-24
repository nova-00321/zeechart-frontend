import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ClientApi from '../../shared/api/core/client';
import { ApiError } from '../../shared/api/core/errors';
import type { Conflict, RetryResult } from '../../shared/api/core/row-versions';
import type { VersionSummary } from '../../shared/api/types';
import type { useAppStore } from '../../shared/store/app-store';
import type { useToastStore } from '../../shared/store/toast-store';
import { memoryStorage } from '../../shared/test/helpers';

// The revisions slice (#71): the versions list, Undo / Redo and the conflict queue, as the History
// panel, the Undo buttons and the conflict dialog use them.

// Made before the mocks below, which are hoisted above everything else.
const api = vi.hoisted(() => {
  /** Calls of a mocked API function, each answered (or refused) by the test when it wants. */
  const calls = () => {
    const pending: {
      args: unknown[];
      resolve: (v: unknown) => void;
      reject: (e: unknown) => void;
    }[] = [];
    const fn = vi.fn(
      (...args: unknown[]) =>
        new Promise((resolve, reject) => pending.push({ args, resolve, reject })),
    );
    return { fn, pending };
  };

  return {
    listVersions: calls(),
    saveVersion: calls(),
    starVersion: calls(),
    restoreVersion: calls(),
    copyVersion: calls(),
    getVersion: calls(),
    getUndoState: calls(),
    step: calls(),
    savesDone: calls(),
  };
});
const settle = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

// `send` hands each call to the mock named for what it does, as the tests below check them.
vi.mock('../../shared/api', async () => {
  const { ROUTES } = await import('../../shared/api/routes');
  return {
    send: (
      verb: string,
      route: string,
      init: { params?: { path?: { id?: string } }; body?: { starred?: boolean } } = {},
    ) => {
      const id = init.params?.path?.id as string;
      switch (`${verb} ${route}`) {
        case `get ${ROUTES.projects.versions}`:
          return api.listVersions.fn(id);
        case `post ${ROUTES.projects.versions}`:
          return api.saveVersion.fn(id);
        case `patch ${ROUTES.versions.byId}`:
          return api.starVersion.fn(id, init.body?.starred);
        case `post ${ROUTES.versions.restore}`:
          return api.restoreVersion.fn(id);
        case `post ${ROUTES.versions.copy}`:
          return api.copyVersion.fn(id);
        case `get ${ROUTES.versions.byId}`:
          return api.getVersion.fn(id);
        case `get ${ROUTES.projects.undoState}`:
          return api.getUndoState.fn(id);
        case `post ${ROUTES.projects.undo}`:
          return api.step.fn(id, 'undo');
        case `post ${ROUTES.projects.redo}`:
          return api.step.fn(id, 'redo');
        default:
          throw new Error(`no mock for ${verb} ${route}`);
      }
    },
  };
});
vi.mock('../../shared/api/core/client', async (original) => ({
  ...(await original<typeof ClientApi>()),
  savesDone: api.savesDone.fn,
}));

const version = (number: number, starred = false) =>
  ({ id: `v${number}`, number, starred }) as unknown as VersionSummary;
const undo = (summary: string) => ({ undo: { summary }, redo: null });

let store: typeof useAppStore;
let toasts: typeof useToastStore;
const board = { refreshTasks: vi.fn(), refreshEvents: vi.fn(), refreshProjects: vi.fn() };
const projects = { loadProjectsNow: vi.fn(async () => true), selectProject: vi.fn() };

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage());
  store = (await import('../../shared/store/app-store')).useAppStore;
  toasts = (await import('../../shared/store/toast-store')).useToastStore;
});

beforeEach(() => {
  for (const mock of Object.values(api)) {
    mock.pending.length = 0;
    mock.fn.mockClear();
  }
  for (const mock of [...Object.values(board), ...Object.values(projects)]) mock.mockClear();
  store.setState(store.getInitialState(), true);
  store.setState({ ...board, ...projects, selectedProjectId: 'A' });
  toasts.setState({ toasts: [] });
});

const titles = () => toasts.getState().toasts.map((toast) => toast.title);
const refused = (message: string) => new ApiError(message, 409);

describe('versions', () => {
  it('loads the list for the project on screen', async () => {
    void store.getState().fetchVersions('A');
    api.listVersions.pending[0]!.resolve([version(2), version(1)]);
    await settle();

    expect(store.getState().versionsOf).toBe('A');
    expect(store.getState().versions.map((item) => item.number)).toEqual([2, 1]);
  });

  it('an older load landing last is dropped', async () => {
    void store.getState().fetchVersions('A');
    void store.getState().fetchVersions('A');
    api.listVersions.pending[1]!.resolve([version(3), version(2)]);
    await settle();
    api.listVersions.pending[0]!.resolve([version(2)]);
    await settle();

    expect(store.getState().versions.map((item) => item.number)).toEqual([3, 2]);
  });

  it('an answer for a project no longer on screen is dropped', async () => {
    void store.getState().fetchVersions('A');
    store.setState({ selectedProjectId: 'B' });
    api.listVersions.pending[0]!.resolve([version(1)]);
    await settle();

    expect(store.getState().versionsOf).toBeNull();
  });

  it('a failed load is remembered (the panel offers to try again), and cleared by the next', async () => {
    void store.getState().fetchVersions('A');
    api.listVersions.pending[0]!.reject(refused('down'));
    await settle();
    expect(store.getState().versionsFailed).toBe(true);

    void store.getState().fetchVersions('A');
    api.listVersions.pending[1]!.resolve([version(1)]);
    await settle();
    expect(store.getState().versionsFailed).toBe(false);
  });

  it('save: busy while it saves, then said and the list loaded again', async () => {
    const saving = store.getState().saveVersion('A');
    expect(store.getState().savingVersion).toBe(true);
    api.saveVersion.pending[0]!.resolve({ number: 4 });

    expect(await saving).toBe(true);
    expect(store.getState().savingVersion).toBe(false);
    expect(titles()).toContain('Saved as v4');
    expect(api.listVersions.fn).toHaveBeenCalledWith('A');
  });

  it('star: at once on screen, put back when the server says no', async () => {
    store.setState({ versions: [version(1)], versionsOf: 'A' });
    const starring = store.getState().starVersion(version(1));
    expect(store.getState().versions[0]!.starred).toBe(true);

    api.starVersion.pending[0]!.reject(refused('no'));
    expect(await starring).toBe(false);
    expect(store.getState().versions[0]!.starred).toBe(false);
    expect(titles()).toContain("Couldn't change the star");
  });

  it('restore: the board and the list are loaded again (this tab is not told of its own change)', async () => {
    const restoring = store.getState().restoreVersion('A', version(2));
    expect(store.getState().restoringVersion).toBe(true);
    api.restoreVersion.pending[0]!.resolve({ savedAs: 7 });

    expect(await restoring).toBe(true);
    expect(store.getState().restoringVersion).toBe(false);
    expect(titles()).toContain('Restored v2');
    expect(board.refreshTasks).toHaveBeenCalled();
    expect(board.refreshEvents).toHaveBeenCalled();
    expect(board.refreshProjects).toHaveBeenCalled();
    expect(api.listVersions.fn).toHaveBeenCalledWith('A');
  });

  it('restore refused: said, and nothing loaded again', async () => {
    const restoring = store.getState().restoreVersion('A', version(2));
    api.restoreVersion.pending[0]!.reject(refused('archived'));

    expect(await restoring).toBe(false);
    expect(titles()).toContain("Couldn't restore v2");
    expect(board.refreshTasks).not.toHaveBeenCalled();
  });

  it('copy: the new project is loaded and opened', async () => {
    const copying = store.getState().copyVersion(version(3), 'Plan');
    expect(store.getState().copyingVersion).toBe(true);
    api.copyVersion.pending[0]!.resolve({ id: 'C', name: 'Plan (v3)' });

    expect(await copying).toBe(true);
    expect(projects.loadProjectsNow).toHaveBeenCalled();
    expect(projects.selectProject).toHaveBeenCalledWith('C');
    expect(store.getState().copyingVersion).toBe(false);
  });

  it('open: the version with its contents, or null (said) when it could not be loaded', async () => {
    const opening = store.getState().openVersion(version(1));
    api.getVersion.pending[0]!.resolve({ id: 'v1', number: 1, content: {} });
    expect(await opening).toMatchObject({ id: 'v1' });

    const failing = store.getState().openVersion(version(1));
    api.getVersion.pending[1]!.reject(refused('gone'));
    expect(await failing).toBeNull();
    expect(titles()).toContain("Couldn't open v1");
  });
});

describe('undo and redo', () => {
  it('an older undo state landing last is dropped; another project’s is too', async () => {
    void store.getState().fetchUndoState('A');
    void store.getState().fetchUndoState('A');
    api.getUndoState.pending[1]!.resolve(undo('newer'));
    await settle();
    api.getUndoState.pending[0]!.resolve(undo('older'));
    await settle();
    expect(store.getState().undoState).toEqual(undo('newer'));

    void store.getState().fetchUndoState('A');
    store.setState({ selectedProjectId: 'B' });
    api.getUndoState.pending[2]!.resolve(undo('of A'));
    await settle();
    expect(store.getState().undoState).toEqual(undo('newer'));
  });

  it('waits for the saves on their way, then undoes and loads the board again', async () => {
    const undoing = store.getState().undoStep('A', 'undo');
    await settle();
    expect(api.step.fn).not.toHaveBeenCalled();
    expect(store.getState().undoBusy).toBe(true);

    api.savesDone.pending[0]!.resolve(undefined);
    await settle();
    expect(api.step.fn).toHaveBeenCalledWith('A', 'undo');
    api.step.pending[0]!.resolve({});
    await undoing;

    expect(board.refreshTasks).toHaveBeenCalled();
    expect(store.getState().undoBusy).toBe(false);
    expect(api.getUndoState.fn).toHaveBeenCalledWith('A');
  });

  it('one at a time: a second press while one is on its way does nothing', async () => {
    void store.getState().undoStep('A', 'undo');
    await store.getState().undoStep('A', 'redo');

    expect(api.savesDone.fn).toHaveBeenCalledTimes(1);
  });

  it('another project opened while the saves finished: not that one’s to undo', async () => {
    const undoing = store.getState().undoStep('A', 'undo');
    store.setState({ selectedProjectId: 'B' });
    api.savesDone.pending[0]!.resolve(undefined);
    await undoing;

    expect(api.step.fn).not.toHaveBeenCalled();
    expect(store.getState().undoBusy).toBe(false);
  });

  it('a refusal is said', async () => {
    const undoing = store.getState().undoStep('A', 'redo');
    api.savesDone.pending[0]!.resolve(undefined);
    await settle();
    api.step.pending[0]!.reject(refused('Someone changed it since'));
    await undoing;

    expect(titles()).toContain("Couldn't redo");
    expect(board.refreshTasks).not.toHaveBeenCalled();
  });
});

describe('conflicts', () => {
  const conflict = (message: string, retry: () => Promise<RetryResult>) =>
    ({ message, retry, details: {} }) as unknown as Conflict;

  it('queued in turn, the board loaded again; "Keep theirs" goes on to the next', () => {
    store.getState().addConflict(conflict('first', async () => 'saved'));
    store.getState().addConflict(conflict('second', async () => 'saved'));
    expect(board.refreshTasks).toHaveBeenCalledTimes(2);

    store.getState().keepTheirs();
    expect(store.getState().conflicts.map((item) => item.message)).toEqual(['second']);
  });

  it('"Use mine" sends the save again; while it does, "Keep theirs" waits', async () => {
    let answer: (result: RetryResult) => void = () => undefined;
    const retry = vi.fn(() => new Promise<RetryResult>((resolve) => (answer = resolve)));
    store.getState().addConflict(conflict('first', retry));

    const saving = store.getState().saveMine();
    expect(store.getState().conflictBusy).toBe(true);
    store.getState().keepTheirs();
    expect(store.getState().conflicts).toHaveLength(1);

    answer('failed');
    await saving;
    expect(retry).toHaveBeenCalledTimes(1);
    expect(store.getState().conflicts).toHaveLength(0);
    expect(titles()).toContain("Couldn't save your change");
  });

  it('changed again meanwhile: the new conflict stays for the dialog, and no toast (#73)', async () => {
    store.getState().addConflict(
      conflict('first', async () => {
        // The retry was refused in turn: that conflict reached the queue meanwhile.
        store.getState().addConflict(conflict('again', async () => 'saved'));
        return 'conflict';
      }),
    );

    await store.getState().saveMine();

    expect(store.getState().conflicts.map((item) => item.message)).toEqual(['again']);
    expect(titles()).not.toContain("Couldn't save your change");
  });

  it('cleared when the board closes', () => {
    store.getState().addConflict(conflict('first', async () => 'saved'));
    store.getState().clearConflicts();
    expect(store.getState().conflicts).toEqual([]);
  });
});
