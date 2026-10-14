import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as DependenciesApi from '../../api/dependencies';
import type * as EventsApi from '../../api/events';
import type * as TasksApi from '../../api/tasks';
import type { useAppStore } from '../../store/app-store';
import type { useToastStore } from '../../store/toast-store';

// Answers that land out of order (A → B → A), and actions refused while another is saving. The API
// is replaced by calls whose answers the test gives, in the order it chooses.

/** A call whose answer the test gives later, in any order. */
const later = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
};
const pending = new Map<string, ReturnType<typeof later<unknown>>[]>();
const answerLater = (name: string) => () => {
  const call = later<unknown>();
  pending.set(name, [...(pending.get(name) ?? []), call]);
  return call.promise;
};
/** Answer the `index`-th call of `name` (in the order they were made), then let the store use it. */
const answer = async (name: string, index: number, value: unknown) => {
  pending.get(name)![index]!.resolve(value);
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

vi.mock('../../api/tasks', async (original) => ({
  ...(await original<typeof TasksApi>()),
  listTasks: vi.fn(answerLater('listTasks')),
  createTask: vi.fn(answerLater('createTask')),
}));
vi.mock('../../api/dependencies', async (original) => ({
  ...(await original<typeof DependenciesApi>()),
  listDependencies: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../api/events', async (original) => ({
  ...(await original<typeof EventsApi>()),
  listEvents: vi.fn(answerLater('listEvents')),
}));

const task = (id: string, extra: object = {}) => ({
  id,
  name: id,
  projectId: 'A',
  parentId: null,
  type: 'task',
  order: 1,
  createdAt: '2026-10-01T00:00:00Z',
  ...extra,
});

let store: typeof useAppStore;
let toasts: typeof useToastStore;

beforeAll(async () => {
  // Node has no localStorage: the token is read from it when api/session.ts loads.
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  store = (await import('../../store/app-store')).useAppStore;
  toasts = (await import('../../store/toast-store')).useToastStore;
});

beforeEach(() => {
  pending.clear();
  store.setState(store.getInitialState(), true);
  toasts.setState({ toasts: [] });
});

const names = () => store.getState().tasks.map((t) => t.name);

describe('task list answers that land out of order', () => {
  it('A → B → A: the first answer for A, landing last, does not replace the newer one', async () => {
    const { fetchTasks } = store.getState();
    void fetchTasks('A');
    void fetchTasks('B');
    void fetchTasks('A');
    await answer('listTasks', 2, [task('new A')]);
    await answer('listTasks', 0, [task('old A')]);
    await answer('listTasks', 1, [task('B', { projectId: 'B' })]);

    expect(names()).toEqual(['new A']);
    expect(store.getState().tasksStatus).toBe('ready');
  });

  it('a refresh that began before the switch, landing after the new load, is dropped too', async () => {
    void store.getState().fetchTasks('A');
    await answer('listTasks', 0, [task('first A')]);
    void store.getState().refreshTasks(); // from another tab's change, say
    void store.getState().fetchTasks('B');
    void store.getState().fetchTasks('A');
    await answer('listTasks', 3, [task('new A')]);
    await answer('listTasks', 1, [task('old A, refreshed')]);

    expect(names()).toEqual(['new A']);
  });

  it('a refresh newer than a load still on its way shows its answer, and the list is no longer loading', async () => {
    void store.getState().fetchTasks('A');
    void store.getState().refreshTasks();
    await answer('listTasks', 1, [task('refreshed A')]);
    expect(store.getState().tasksStatus).toBe('ready');
    await answer('listTasks', 0, [task('older A')]);

    expect(names()).toEqual(['refreshed A']);
    expect(store.getState().tasksStatus).toBe('ready');
  });
});

describe('event list answers that land out of order', () => {
  it('A → B → A: the first answer for A, landing last, does not replace the newer one', async () => {
    const { fetchEvents } = store.getState();
    void fetchEvents('A');
    void fetchEvents('B');
    void fetchEvents('A');
    await answer('listEvents', 2, [{ id: 'new', name: 'new A', startDate: '2026-11-01' }]);
    await answer('listEvents', 0, [{ id: 'old', name: 'old A', startDate: '2026-11-01' }]);

    expect(store.getState().events.map((e) => e.name)).toEqual(['new A']);
  });
});

describe('the selection after a delete', () => {
  it('unchecks the deleted tasks from the selection as it is then: tasks checked meanwhile stay checked', () => {
    store.setState({ checkedTaskIds: ['t1', 't2'] });
    // The delete of t1 and t2 is running; meanwhile t3 is checked as well.
    const atStart = store.getState().checkedTaskIds;
    store.getState().setCheckedTaskIds([...atStart, 't3']);

    store.getState().uncheckTasks(['t1', 't2']);

    expect(store.getState().checkedTaskIds).toEqual(['t3']);
  });
});

describe('an action while another one is saving', () => {
  const refusedSaying = () =>
    expect(toasts.getState().toasts.map((t) => t.title)).toEqual([
      'Wait for the last change to finish',
    ]);

  it('adding a task while one is being added: refused, and said so', async () => {
    const input = { name: 'X', projectId: 'A' } as never;
    void store.getState().createTask(input);
    expect(await store.getState().createTask(input)).toBeNull();
    refusedSaying();
  });

  const busy = () =>
    store.setState({
      tasksBusy: true,
      tasksProjectId: 'A',
      tasks: [task('t1'), task('t2'), task('g', { type: 'group' })] as never,
    });
  const actions: [string, () => Promise<boolean>][] = [
    ['delete', () => store.getState().deleteTasks(['t1'])],
    ['set priority', () => store.getState().setTasksPriority(['t1'], 'high')],
    ['duplicate', () => store.getState().duplicateTask('t1')],
    ['ungroup', () => store.getState().releaseGroup('g')],
    ['group', () => store.getState().groupTasks(['t1', 't2'], 'G')],
  ];
  for (const [name, run] of actions) {
    it(`${name} while several tasks are being changed: refused, and said so`, async () => {
      busy();
      expect(await run()).toBe(false);
      refusedSaying();
    });
  }
});
