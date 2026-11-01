import { beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import { ApiError, ConflictError } from '../../shared/api/core/errors';
import { dependenciesApi } from '../../shared/test/api-mocks';
import { tasksApi } from '../../shared/test/api-mocks';
import type { Dependency, Task } from '../../shared/api/types';
import { useToastStore } from '../../shared/store/toast-store';
import { createTaskSlice, type TaskSlice } from './task-slice';

// What the task actions show and send: create, edit, move in the list, group, delete, and a drag on
// the chart. The API is replaced; each test says what the server answers.

vi.mock('../../shared/api', async () => (await import('../../shared/test/api-mocks')).apiModule);

const api = tasksApi;
const linksApi = dependenciesApi;

const PROJECT = 'project-1';

const task = (id: string, fields: Partial<Task> = {}): Task =>
  ({
    id,
    name: id,
    description: null,
    type: 'task',
    parentId: null,
    order: 1,
    startDate: '2026-10-01T00:00:00.000Z',
    endDate: '2026-10-05T00:00:00.000Z',
    progress: 0,
    priority: 'medium',
    color: '#3b82f6',
    projectId: PROJECT,
    createdAt: `2026-01-01T00:00:00.000Z`,
    updatedAt: `2026-01-01T00:00:00.000Z`,
    ...fields,
  }) as Task;

const link = (id: string, fromTaskId: string, toTaskId: string) =>
  ({ id, fromTaskId, toTaskId, type: 'FS', lagDays: 0 }) as Dependency;

/** The task slice on its own, with the links it reads, showing `tasks` of PROJECT. */
const makeStore = (tasks: Task[], dependencies: Dependency[] = []) => {
  const store = create<TaskSlice & { dependencies: Dependency[] }>()((...a) => ({
    ...createTaskSlice(...a),
    dependencies,
  }));
  store.setState({ tasks, tasksProjectId: PROJECT, tasksStatus: 'ready' });
  return store;
};

const toasts = () => useToastStore.getState().toasts.map((t) => `${t.variant}: ${t.title}`);

/** A promise the test resolves or rejects when it chooses. */
const held = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => ((resolve = yes), (reject = no)));
  return { promise, resolve, reject };
};

/** Lets the slice handle the answers it was given. */
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const view = (tasks: Task[]) =>
  tasks.map((t) => [t.id, t.parentId, t.order, t.type, t.startDate.slice(0, 10)]);

beforeEach(() => {
  vi.resetAllMocks();
  useToastStore.setState({ toasts: [] });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  // A reload after a change answers "nothing new" unless a test says otherwise.
  api.listTasks.mockReturnValue(new Promise(() => undefined));
  linksApi.listDependencies.mockResolvedValue([]);
});

describe('createTask', () => {
  it('adds the new task to the list on screen and says so', async () => {
    const store = makeStore([task('A')]);
    api.createTask.mockResolvedValue(task('B', { name: 'Design' }));

    const created = await store.getState().createTask({ name: 'Design' } as never);

    expect(created?.id).toBe('B');
    expect(store.getState().tasks.map((t) => t.id)).toEqual(['A', 'B']);
    expect(store.getState().taskCreating).toBe(false);
    expect(toasts()).toEqual(['success: Task added']);
  });

  it("does not add it to another project's list (the user switched while it saved)", async () => {
    const store = makeStore([task('A')]);
    api.createTask.mockResolvedValue(task('B', { projectId: 'project-2' }));

    await store.getState().createTask({ name: 'B' } as never);

    expect(store.getState().tasks.map((t) => t.id)).toEqual(['A']);
  });

  it('on failure adds nothing, says why, and can be tried again', async () => {
    const store = makeStore([task('A')]);
    api.createTask.mockRejectedValue(new ApiError('The name must not be empty', 400));

    expect(await store.getState().createTask({ name: '' } as never)).toBeNull();

    expect(store.getState().tasks.map((t) => t.id)).toEqual(['A']);
    expect(store.getState().taskCreating).toBe(false);
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      variant: 'error',
      title: "Couldn't add the task",
      description: 'The name must not be empty',
    });
  });

  it('sends one task for a double click, not two', async () => {
    const store = makeStore([]);
    const answer = held<Task>();
    api.createTask.mockReturnValue(answer.promise);

    const first = store.getState().createTask({ name: 'B' } as never);
    const second = store.getState().createTask({ name: 'B' } as never);
    answer.resolve(task('B'));

    expect(await second).toBeNull();
    expect((await first)?.id).toBe('B');
    expect(api.createTask).toHaveBeenCalledTimes(1);
  });
});

describe('updateTask', () => {
  it('puts the saved task in the list', async () => {
    const store = makeStore([task('A'), task('B')]);
    api.updateTask.mockResolvedValue(task('B', { name: 'Renamed', color: '#ef4444' }));

    expect(await store.getState().updateTask('B', { name: 'Renamed', color: '#ef4444' })).toBe(
      true,
    );

    expect(api.updateTask).toHaveBeenCalledWith('B', { name: 'Renamed', color: '#ef4444' });
    expect(store.getState().tasks[1]).toMatchObject({ name: 'Renamed', color: '#ef4444' });
    // Nothing else can have moved: no reload.
    expect(api.listTasks).not.toHaveBeenCalled();
  });

  it('reloads after new dates of a task in a group (the server fits the group to it)', async () => {
    const store = makeStore([task('G', { type: 'group' }), task('A', { parentId: 'G' })]);
    api.updateTask.mockResolvedValue(task('A', { parentId: 'G', endDate: '2026-10-09' }));

    await store.getState().updateTask('A', { endDate: '2026-10-09' });

    expect(api.listTasks).toHaveBeenCalledWith(PROJECT);
  });

  it("reloads after a new progress of a task in a group, when the answer can't carry its groups (#102)", async () => {
    const store = makeStore([task('G', { type: 'group' }), task('A', { parentId: 'G' })]);
    // No changed rows in the answer (too many to send): the group's new average isn't in it.
    api.updateTask.mockResolvedValue(task('A', { parentId: 'G', progress: 100 }));

    await store.getState().updateTask('A', { progress: 100 });

    expect(api.listTasks).toHaveBeenCalledWith(PROJECT);
  });

  it('no reload for a new progress of a top-level task: no group to follow it', async () => {
    const store = makeStore([task('A')]);
    api.updateTask.mockResolvedValue(task('A', { progress: 100 }));

    await store.getState().updateTask('A', { progress: 100 });

    expect(api.listTasks).not.toHaveBeenCalled();
  });

  it('tells the caller when the save was refused because someone else changed the task', async () => {
    const store = makeStore([task('A')]);
    api.updateTask.mockRejectedValue(new ConflictError('Bob changed it meanwhile'));
    const failure: { conflict?: boolean } = {};

    expect(await store.getState().updateTask('A', { name: 'Mine' }, failure)).toBe(false);

    expect(failure.conflict).toBe(true);
    expect(store.getState().tasks[0]!.name).toBe('A');
  });

  it('any other failure is not a conflict, and a toast says why', async () => {
    const store = makeStore([task('A')]);
    api.updateTask.mockRejectedValue(new ApiError('The server ran into a problem.', 500));
    const failure: { conflict?: boolean } = {};

    expect(await store.getState().updateTask('A', { name: 'Mine' }, failure)).toBe(false);

    expect(failure.conflict).toBe(false);
    expect(toasts()).toEqual(["error: Couldn't save the task"]);
  });
});

describe('moveTaskTo (dragging a row in the list)', () => {
  const level = () => [
    task('A', { order: 1 }),
    task('B', { order: 2 }),
    task('C', { order: 3 }),
    task('P', { order: 4 }),
  ];

  it('shows the new place at once, numbered 1, 2, 3 as the server will, and saves it', async () => {
    const store = makeStore(level());
    const answer = held<Task>();
    api.moveTask.mockReturnValue(answer.promise);

    const moving = store.getState().moveTaskTo('C', null, 0);
    // The reload after it: the server has what is shown.
    api.listTasks.mockResolvedValue(store.getState().tasks);

    expect(view(store.getState().tasks).map(([id, , order]) => [id, order])).toEqual([
      ['A', 2],
      ['B', 3],
      ['C', 1],
      ['P', 4],
    ]);
    answer.resolve(task('C'));
    expect(await moving).toBe(true);
    expect(api.moveTask).toHaveBeenCalledWith('C', null, 0);
  });

  it('a plain task that another is dropped into becomes a group', async () => {
    const store = makeStore(level());
    api.moveTask.mockReturnValue(new Promise(() => undefined));

    void store.getState().moveTaskTo('A', 'P', 0);

    expect(store.getState().tasks.find((t) => t.id === 'P')!.type).toBe('group');
    expect(store.getState().tasks.find((t) => t.id === 'A')).toMatchObject({
      parentId: 'P',
      order: 1,
    });
  });

  it('on failure puts back the places and the type, keeps other changes made meanwhile, and says so', async () => {
    const store = makeStore(level());
    const answer = held<Task>();
    api.moveTask.mockReturnValue(answer.promise);

    const moving = store.getState().moveTaskTo('A', 'P', 0);
    // The moved task renamed while the move was out.
    store.setState((s) => ({
      tasks: s.tasks.map((t) => (t.id === 'A' ? { ...t, name: 'Renamed' } : t)),
    }));
    answer.reject(new ApiError('Moving here would create a cycle', 400));

    expect(await moving).toBe(false);
    expect(view(store.getState().tasks)).toEqual(view(level()));
    expect(store.getState().tasks.find((t) => t.id === 'A')!.name).toBe('Renamed');
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      title: "Couldn't move the task",
      description: 'Moving here would create a cycle',
    });
  });

  it('sends nothing when the task is dropped where it already is', async () => {
    const store = makeStore(level());
    expect(await store.getState().moveTaskTo('B', null, 1)).toBe(true);
    expect(api.moveTask).not.toHaveBeenCalled();
  });
});

describe('groupTasks', () => {
  it('makes a group over the dates of its tasks, where the first one was, and moves them in', async () => {
    const store = makeStore([
      task('A', { order: 1 }),
      task('B', {
        order: 3,
        color: '#22c55e',
        startDate: '2026-09-20T00:00:00.000Z',
        endDate: '2026-10-02T00:00:00.000Z',
      }),
      task('C', {
        order: 2,
        color: '#ef4444',
        startDate: '2026-10-03T00:00:00.000Z',
        endDate: '2026-11-15T00:00:00.000Z',
      }),
    ]);
    api.createTask.mockResolvedValue(task('G', { type: 'group' }));
    api.moveTask.mockResolvedValue(task('x'));
    api.listTasks.mockResolvedValue([task('reloaded')]);

    expect(await store.getState().groupTasks(['C', 'B'], 'Phase 1')).toBe(true);

    expect(api.createTask).toHaveBeenCalledWith({
      name: 'Phase 1',
      type: 'group',
      projectId: PROJECT,
      color: '#22c55e', // the first of them in the list
      order: 2,
      startDate: '2026-09-20',
      endDate: '2026-11-15',
    });
    // One after another, in the order the list shows them, so they keep it inside the group.
    expect(api.moveTask.mock.calls).toEqual([
      ['B', 'G', 0],
      ['C', 'G', 1],
    ]);
    // Several tasks changed: the list is the server's.
    expect(store.getState().tasks.map((t) => t.id)).toEqual(['reloaded']);
    expect(store.getState().tasksBusy).toBe(false);
    expect(toasts()).toEqual(['success: Group created']);
  });

  it('keeps a picked group whole: a picked task inside it is not moved out of it', async () => {
    const store = makeStore([
      task('G1', { type: 'group' }),
      task('A', { parentId: 'G1' }),
      task('B'),
    ]);
    api.createTask.mockResolvedValue(task('G', { type: 'group' }));
    api.moveTask.mockResolvedValue(task('x'));
    api.listTasks.mockResolvedValue([]);

    await store.getState().groupTasks(['G1', 'A', 'B'], 'Phase');

    expect(api.moveTask.mock.calls).toEqual([
      ['G1', 'G', 0],
      ['B', 'G', 1],
    ]);
  });

  it('keeps the order the list shows: a picked task inside a group comes after that group', async () => {
    const store = makeStore([
      task('G1', { type: 'group', order: 1 }),
      task('B', { order: 2 }),
      task('A', { parentId: 'G1' }),
    ]);
    api.createTask.mockResolvedValue(task('G', { type: 'group' }));
    api.moveTask.mockResolvedValue(task('x'));
    api.listTasks.mockResolvedValue([]);

    // Shown as 1 G1, 1.1 A, 2 B: A goes in before B, though it comes last in the store.
    await store.getState().groupTasks(['B', 'A'], 'Phase');

    expect(api.moveTask.mock.calls).toEqual([
      ['A', 'G', 0],
      ['B', 'G', 1],
    ]);
  });

  it('once the group exists, says it is done even if a task could not be moved in (no second group on retry)', async () => {
    const store = makeStore([task('A'), task('B'), task('C')]);
    api.createTask.mockResolvedValue(task('G', { type: 'group' }));
    api.moveTask
      .mockRejectedValueOnce(new ApiError('Task not found', 404))
      .mockResolvedValue(task('x'));
    api.listTasks.mockResolvedValue([]);

    expect(await store.getState().groupTasks(['A', 'B', 'C'], 'Phase')).toBe(true);
    // The rest still go in, from the first place.
    expect(api.moveTask.mock.calls).toEqual([
      ['A', 'G', 0],
      ['B', 'G', 0],
      ['C', 'G', 1],
    ]);
    expect(toasts()).toEqual(["error: Couldn't move every task into the group"]);
  });

  it('when the group could not be made, says so and resolves false', async () => {
    const store = makeStore([task('A')]);
    api.createTask.mockRejectedValue(new ApiError('Name too long', 400));

    expect(await store.getState().groupTasks(['A'], 'x'.repeat(300))).toBe(false);
    expect(api.moveTask).not.toHaveBeenCalled();
    expect(toasts()).toEqual(["error: Couldn't create the group"]);
  });
});

describe('deleteTasks', () => {
  it('removes what went, keeps what failed, and says how many failed', async () => {
    const store = makeStore(
      [
        task('G', { type: 'group' }),
        task('G1', { parentId: 'G' }),
        task('Gone'),
        task('Stuck'),
        task('Other'),
      ],
      [link('L1', 'Other', 'G'), link('L2', 'Gone', 'Stuck'), link('L3', 'Stuck', 'Other')],
    );
    api.deleteTask.mockImplementation((id) =>
      id === 'Stuck'
        ? Promise.reject(new ApiError('The server ran into a problem.', 500))
        : id === 'Gone'
          ? // Someone else deleted it already: it is gone either way.
            Promise.reject(new ApiError('Task not found', 404))
          : Promise.resolve(),
    );

    expect(await store.getState().deleteTasks(['G', 'Gone', 'Stuck'])).toBe(false);

    // One after the other (each delete fits the group it was in).
    expect(api.deleteTask.mock.calls.map(([id]) => id)).toEqual(['G', 'Gone', 'Stuck']);
    expect(view(store.getState().tasks).map(([id, parent]) => [id, parent])).toEqual([
      ['G1', null], // a deleted group's tasks stay, at the top level
      ['Stuck', null],
      ['Other', null],
    ]);
    expect(store.getState().dependencies.map((l) => l.id)).toEqual(['L3']);
    expect(store.getState().tasksBusy).toBe(false);
    expect(toasts()).toEqual(["error: Couldn't delete 1 of 3 tasks"]);
  });

  // Known bug, to be fixed under its own ticket: the toast gives the reason of the first refused
  // delete, which can be a 404 already counted as gone, not the delete that actually failed.
  // `it.fails` passes while the bug is there; when it is fixed, make this a plain `it`.
  it.fails('gives the reason of the delete that failed, not of one already gone', async () => {
    const store = makeStore([task('Gone'), task('Stuck')]);
    api.deleteTask.mockImplementation((id) =>
      Promise.reject(
        id === 'Gone'
          ? new ApiError('Task not found', 404)
          : new ApiError('The server ran into a problem.', 500),
      ),
    );

    await store.getState().deleteTasks(['Gone', 'Stuck']);

    expect(useToastStore.getState().toasts[0]).toMatchObject({
      title: "Couldn't delete 1 of 2 tasks",
      description: 'The server ran into a problem.',
    });
  });

  it('says how many went when all did', async () => {
    const store = makeStore([task('A'), task('B')]);
    api.deleteTask.mockResolvedValue(undefined);

    expect(await store.getState().deleteTasks(['A', 'B'])).toBe(true);

    expect(store.getState().tasks).toEqual([]);
    expect(toasts()).toEqual(['success: 2 tasks deleted']);
  });
});

describe('moveTasks (a drag on the chart)', () => {
  const drag = { id: 'A', startDate: '2026-10-10', endDate: '2026-10-14' };

  it('shows the new dates before the server answers', () => {
    const store = makeStore([task('A')]);
    api.updateTask.mockReturnValue(new Promise(() => undefined));

    store.getState().moveTasks([drag]);

    expect(store.getState().tasks[0]).toMatchObject({
      startDate: '2026-10-10',
      endDate: '2026-10-14',
    });
    expect(api.updateTask).toHaveBeenCalledWith('A', {
      startDate: '2026-10-10',
      endDate: '2026-10-14',
    });
  });

  it('when the save fails, the bar goes back to its old dates and a toast says so', async () => {
    const store = makeStore([task('A')]);
    api.updateTask.mockRejectedValue(
      new ApiError('The end date must not be before the start', 400),
    );

    store.getState().moveTasks([drag]);
    await settle();

    expect(store.getState().tasks[0]).toMatchObject({
      startDate: '2026-10-01T00:00:00.000Z',
      endDate: '2026-10-05T00:00:00.000Z',
    });
    expect(toasts()).toEqual(["error: Couldn't save the new dates"]);
  });

  it('when someone else changed the task, the bar stays where it was dropped (the conflict dialog decides)', async () => {
    const store = makeStore([task('A')]);
    api.updateTask.mockRejectedValue(new ConflictError('Bob changed it meanwhile'));

    store.getState().moveTasks([drag]);
    await settle();

    expect(store.getState().tasks[0]).toMatchObject({
      startDate: '2026-10-10',
      endDate: '2026-10-14',
    });
    expect(toasts()).toEqual([]);
  });

  it('sends nothing for a click on a bar (a drag that ended where it began)', () => {
    const store = makeStore([task('A')]);
    store.getState().moveTasks([{ id: 'A', startDate: '2026-10-01', endDate: '2026-10-05' }]);
    expect(api.updateTask).not.toHaveBeenCalled();
  });
});

describe('moveTasks: groups, failures half saved, and answers out of order', () => {
  const day = (date: string) => `${date}T00:00:00.000Z`;
  const dated = (id: string, start: string, end: string, fields: Partial<Task> = {}) =>
    task(id, { startDate: day(start), endDate: day(end), ...fields });
  const dates = (store: ReturnType<typeof makeStore>) =>
    Object.fromEntries(
      store
        .getState()
        .tasks.map((t) => [t.id, `${t.startDate.slice(0, 10)}..${t.endDate.slice(0, 10)}`]),
    );
  const sentIds = () => api.updateTask.mock.calls.map(([id, body]) => `${id} ${body.startDate}`);

  it('a group dragged as a whole takes everything inside it along; only the group is sent', async () => {
    const store = makeStore([
      dated('G', '2026-10-01', '2026-10-10', { type: 'group' }),
      dated('A', '2026-10-01', '2026-10-05', { parentId: 'G', type: 'group' }),
      dated('A1', '2026-10-02', '2026-10-03', { parentId: 'A' }),
      dated('Other', '2026-10-01', '2026-10-02'),
    ]);
    api.updateTask.mockReturnValue(new Promise(() => undefined));

    store.getState().moveTasks([{ id: 'G', startDate: '2026-10-04', endDate: '2026-10-13' }]);

    expect(dates(store)).toEqual({
      G: '2026-10-04..2026-10-13',
      A: '2026-10-04..2026-10-08',
      A1: '2026-10-05..2026-10-06',
      Other: '2026-10-01..2026-10-02',
    });
    await settle();
    // The server moves the tasks inside: sending them as well would move them twice.
    expect(sentIds()).toEqual(['G 2026-10-04']);
  });

  it('a group the chart only stretched to fit a task is shown but not sent (the server fits it)', async () => {
    const store = makeStore([
      dated('G', '2026-10-01', '2026-10-05', { type: 'group' }),
      dated('A', '2026-10-01', '2026-10-05', { parentId: 'G' }),
    ]);
    api.updateTask.mockImplementation((id, body) =>
      Promise.resolve(dated(id, body.startDate!, body.endDate!, { parentId: 'G' })),
    );

    store.getState().moveTasks([
      { id: 'A', startDate: '2026-10-01', endDate: '2026-10-09' },
      { id: 'G', startDate: '2026-10-01', endDate: '2026-10-09' },
    ]);

    expect(dates(store).G).toBe('2026-10-01..2026-10-09');
    // Groups go after the tasks: the task's save is answered, and still the group is not sent.
    await settle();
    expect(sentIds()).toEqual(['A 2026-10-01']);
  });

  it('saves the tasks first and a group only after them', async () => {
    const store = makeStore([
      dated('Outer', '2026-10-01', '2026-10-10', { type: 'group' }),
      dated('Inner', '2026-10-01', '2026-10-05', { type: 'group', parentId: 'Outer' }),
      dated('B', '2026-10-01', '2026-10-02'),
    ]);
    const answers: (() => void)[] = [];
    api.updateTask.mockImplementation(
      (id) => new Promise((resolve) => answers.push(() => resolve(task(id)))),
    );

    store.getState().moveTasks([
      // Both groups moved as a whole (same length). Inner is inside Outer, which moves it
      // already, so only Outer and B are sent.
      { id: 'Outer', startDate: '2026-10-02', endDate: '2026-10-11' },
      { id: 'Inner', startDate: '2026-10-02', endDate: '2026-10-06' },
      { id: 'B', startDate: '2026-10-05', endDate: '2026-10-06' },
    ]);
    await settle();
    expect(sentIds()).toEqual(['B 2026-10-05']);
    answers[0]!();
    await settle();
    expect(sentIds()).toEqual(['B 2026-10-05', 'Outer 2026-10-02']);
  });

  it('groups resized on their own go deepest first, the outer one after the inner one', async () => {
    const store = makeStore([
      dated('Outer', '2026-10-01', '2026-10-10', { type: 'group' }),
      dated('Inner', '2026-10-01', '2026-10-05', { type: 'group', parentId: 'Outer' }),
    ]);
    const answers: (() => void)[] = [];
    api.updateTask.mockImplementation(
      (id) => new Promise((resolve) => answers.push(() => resolve(task(id)))),
    );

    store.getState().moveTasks([
      { id: 'Outer', startDate: '2026-10-01', endDate: '2026-10-20' },
      { id: 'Inner', startDate: '2026-10-01', endDate: '2026-10-15' },
    ]);
    await settle();
    expect(api.updateTask.mock.calls.map(([id]) => id)).toEqual(['Inner']);
    answers[0]!();
    await settle();
    expect(api.updateTask.mock.calls.map(([id]) => id)).toEqual(['Inner', 'Outer']);
  });

  it('when a group fails after a task was saved, the task is sent back to its old dates too', async () => {
    const store = makeStore([
      dated('G', '2026-10-01', '2026-10-10', { type: 'group' }),
      dated('B', '2026-10-01', '2026-10-02'),
    ]);
    api.updateTask.mockImplementation((id, body) =>
      id === 'G' && body.startDate === '2026-10-03'
        ? Promise.reject(new ApiError('The server ran into a problem.', 500))
        : Promise.resolve(task(id)),
    );

    store.getState().moveTasks([
      { id: 'G', startDate: '2026-10-03', endDate: '2026-10-12' },
      { id: 'B', startDate: '2026-10-05', endDate: '2026-10-06' },
    ]);
    await settle();

    expect(sentIds()).toEqual([
      'B 2026-10-05', // saved
      'G 2026-10-03', // refused
      'B 2026-10-01', // sent back
      'G 2026-10-01', // sent back too: the server may have stretched it when it saved a task
    ]);
    expect(dates(store)).toEqual({ G: '2026-10-01..2026-10-10', B: '2026-10-01..2026-10-02' });
    expect(toasts()).toEqual(["error: Couldn't save the new dates"]);
  });

  it('two drags of one task: the first answer, landing last, does not replace the second', async () => {
    const store = makeStore([dated('A', '2026-10-01', '2026-10-05')]);
    const first = held<Task>();
    const second = held<Task>();
    api.updateTask.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    store.getState().moveTasks([{ id: 'A', startDate: '2026-10-03', endDate: '2026-10-07' }]);
    store.getState().moveTasks([{ id: 'A', startDate: '2026-10-08', endDate: '2026-10-12' }]);
    second.resolve(dated('A', '2026-10-08', '2026-10-12'));
    await settle();
    first.resolve(dated('A', '2026-10-03', '2026-10-07'));
    await settle();

    expect(dates(store).A).toBe('2026-10-08..2026-10-12');
  });

  it('two drags of one task: the first one failing does not put the bar back over the second', async () => {
    const store = makeStore([dated('A', '2026-10-01', '2026-10-05')]);
    const first = held<Task>();
    api.updateTask
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(new Promise(() => undefined));

    store.getState().moveTasks([{ id: 'A', startDate: '2026-10-03', endDate: '2026-10-07' }]);
    store.getState().moveTasks([{ id: 'A', startDate: '2026-10-08', endDate: '2026-10-12' }]);
    first.reject(new ApiError('The server ran into a problem.', 500));
    await settle();

    expect(dates(store).A).toBe('2026-10-08..2026-10-12');
  });

  it('a drag that fails half way does not send old dates over a newer drag of a task it saved', async () => {
    const store = makeStore([
      dated('G', '2026-10-01', '2026-10-10', { type: 'group' }),
      dated('B', '2026-10-01', '2026-10-02'),
    ]);
    const group = held<Task>();
    api.updateTask.mockImplementation((id) =>
      id === 'G' ? group.promise : new Promise((resolve) => resolve(task(id))),
    );

    // The first drag: B is saved, then G is sent.
    store.getState().moveTasks([
      { id: 'G', startDate: '2026-10-03', endDate: '2026-10-12' },
      { id: 'B', startDate: '2026-10-05', endDate: '2026-10-06' },
    ]);
    await settle();
    // B dragged again while G's save is out; then G's save fails.
    api.updateTask.mockImplementation((id) =>
      id === 'G' ? Promise.resolve(task(id)) : new Promise(() => undefined),
    );
    store.getState().moveTasks([{ id: 'B', startDate: '2026-10-20', endDate: '2026-10-21' }]);
    group.reject(new ApiError('The server ran into a problem.', 500));
    await settle();

    // G goes back; B is left to its newer drag.
    expect(sentIds()).toEqual(['B 2026-10-05', 'G 2026-10-03', 'B 2026-10-20', 'G 2026-10-01']);
    expect(dates(store).B).toBe('2026-10-20..2026-10-21');
  });

  it('a reload that began before a drag does not put the old dates back when it lands', async () => {
    const store = makeStore([dated('A', '2026-10-01', '2026-10-05')]);
    const reload = held<Task[]>();
    api.listTasks.mockReturnValueOnce(reload.promise);
    api.updateTask.mockReturnValue(new Promise(() => undefined));

    const refreshing = store.getState().refreshTasks();
    store.getState().moveTasks([{ id: 'A', startDate: '2026-10-08', endDate: '2026-10-12' }]);
    reload.resolve([dated('A', '2026-10-01', '2026-10-05')]);

    expect(await refreshing).toBe(false);
    expect(dates(store).A).toBe('2026-10-08..2026-10-12');
  });
});

describe('refreshTasks', () => {
  it('leaves the list as it is when the server has the same tasks (the chart does not redraw)', async () => {
    const shown = [task('A')];
    const store = makeStore(shown);
    api.listTasks.mockResolvedValue([task('A', { updatedAt: '2026-10-14T00:00:00.000Z' })]);

    expect(await store.getState().refreshTasks()).toBe(true);
    expect(store.getState().tasks).toBe(shown);
  });

  it('shows what changed on the server', async () => {
    const store = makeStore([task('A')]);
    api.listTasks.mockResolvedValue([task('A', { name: 'Renamed by Bob' })]);
    linksApi.listDependencies.mockResolvedValue([link('L1', 'A', 'A')]);

    await store.getState().refreshTasks();

    expect(store.getState().tasks[0]!.name).toBe('Renamed by Bob');
    expect(store.getState().dependencies.map((l) => l.id)).toEqual(['L1']);
  });
});

describe('fetchTasks', () => {
  it('opening another project drops the old one at once: its tasks, links and selection', () => {
    const store = makeStore([task('A')], [link('L1', 'A', 'A')]);
    store.setState({ checkedTaskIds: ['A'] });

    void store.getState().fetchTasks('project-2');

    expect(store.getState()).toMatchObject({
      tasksProjectId: 'project-2',
      tasksStatus: 'loading',
      tasks: [],
      dependencies: [],
      checkedTaskIds: [],
    });
  });

  it('shows the tasks when only the links fail to load', async () => {
    const store = makeStore([]);
    api.listTasks.mockResolvedValue([task('A')]);
    linksApi.listDependencies.mockRejectedValue(
      new ApiError('The server ran into a problem.', 500),
    );

    await store.getState().fetchTasks('project-2');

    expect(store.getState().tasksStatus).toBe('ready');
    expect(store.getState().tasks.map((t) => t.id)).toEqual(['A']);
  });

  it('on failure says so with a Retry that loads again, but only while that project is open', async () => {
    const store = makeStore([]);
    api.listTasks.mockRejectedValue(new ApiError('Cannot reach the server.'));

    await store.getState().fetchTasks('project-2');

    expect(store.getState().tasksStatus).toBe('error');
    const shown = useToastStore.getState().toasts[0]!;
    expect(shown.title).toBe("Couldn't load the tasks");
    shown.action!.onClick();
    expect(api.listTasks).toHaveBeenCalledTimes(2);

    await settle();
    store.getState().clearTasks();
    shown.action!.onClick();
    expect(api.listTasks).toHaveBeenCalledTimes(2);
  });
});

describe('changeTaskType', () => {
  it('shows the saved task and reloads (a milestone is one day, its groups may change)', async () => {
    const store = makeStore([task('A')]);
    api.changeTaskType.mockResolvedValue(task('A', { type: 'milestone' }));
    const reload = held<Task[]>();
    api.listTasks.mockReturnValue(reload.promise);

    const changing = store.getState().changeTaskType('A', 'milestone');
    await settle();
    // Shown from the save's answer, before the reload is back.
    expect(store.getState().tasks[0]!.type).toBe('milestone');
    expect(api.listTasks).toHaveBeenCalled();

    reload.resolve([task('A', { type: 'milestone' })]);
    expect(await changing).toBe(true);
  });

  it('on failure keeps the type and says why', async () => {
    const store = makeStore([task('A')]);
    api.changeTaskType.mockRejectedValue(new ApiError('A group must be empty to change', 400));

    expect(await store.getState().changeTaskType('A', 'milestone')).toBe(false);

    expect(store.getState().tasks[0]!.type).toBe('task');
    expect(useToastStore.getState().toasts[0]).toMatchObject({
      title: "Couldn't change the type",
      description: 'A group must be empty to change',
    });
  });
});

describe('duplicateTask', () => {
  it('copies a group with what is inside it, the copy right after the original', async () => {
    const store = makeStore([
      task('G', { type: 'group', order: 1 }),
      task('G1', { parentId: 'G', name: 'Child' }),
      task('B', { order: 2 }),
    ]);
    let next = 0;
    api.createTask.mockImplementation((body) =>
      Promise.resolve(task(`copy${++next}`, { name: body.name, parentId: body.parentId ?? null })),
    );
    api.moveTask.mockResolvedValue(task('copy1'));
    api.listTasks.mockResolvedValue([]);

    expect(await store.getState().duplicateTask('G')).toBe(true);

    expect(api.createTask.mock.calls.map(([body]) => [body.name, body.parentId])).toEqual([
      ['G (copy)', null],
      ['Child', 'copy1'], // inside the copy, not the original
    ]);
    expect(api.moveTask).toHaveBeenCalledWith('copy1', null, 1);
    expect(store.getState().tasksBusy).toBe(false);
    expect(toasts()).toEqual(['success: Task duplicated']);
  });

  it('copies a group without its progress (the server sets it: backend #80), its tasks with theirs', async () => {
    const store = makeStore([
      task('G', { type: 'group', order: 1, progress: 60 }),
      task('G1', { parentId: 'G', name: 'Child', progress: 40 }),
    ]);
    let next = 0;
    api.createTask.mockImplementation((body) =>
      Promise.resolve(task(`copy${++next}`, { name: body.name, parentId: body.parentId ?? null })),
    );
    api.moveTask.mockResolvedValue(task('copy1'));
    api.listTasks.mockResolvedValue([]);

    expect(await store.getState().duplicateTask('G')).toBe(true);

    const [groupBody, childBody] = api.createTask.mock.calls.map(([body]) => body);
    expect(groupBody).not.toHaveProperty('progress');
    expect(childBody).toMatchObject({ name: 'Child', progress: 40 });
  });

  it('keeps copied names within 40 characters, which the server holds new tasks to (#104)', async () => {
    const store = makeStore([
      // 34 characters: " (copy)" made it 41 before #104, and the server refused the copy.
      task('G', { type: 'group', order: 1, name: 'g'.repeat(34) }),
      // A child named before the limit (60 characters).
      task('G1', { parentId: 'G', name: 'c'.repeat(60) }),
    ]);
    let next = 0;
    api.createTask.mockImplementation((body) =>
      Promise.resolve(task(`copy${++next}`, { name: body.name, parentId: body.parentId ?? null })),
    );
    api.moveTask.mockResolvedValue(task('copy1'));
    api.listTasks.mockResolvedValue([]);

    expect(await store.getState().duplicateTask('G')).toBe(true);

    expect(api.createTask.mock.calls.map(([body]) => body.name)).toEqual([
      `${'g'.repeat(33)} (copy)`,
      'c'.repeat(40),
    ]);
  });

  it('on failure says so and can be tried again', async () => {
    const store = makeStore([task('A')]);
    api.createTask.mockRejectedValue(new ApiError('The server ran into a problem.', 500));

    expect(await store.getState().duplicateTask('A')).toBe(false);

    expect(store.getState().tasksBusy).toBe(false);
    expect(toasts()).toEqual(["error: Couldn't duplicate the task"]);
  });
});

describe('releaseGroup', () => {
  it("moves the group's tasks to where it was, in their order, deletes it, and drops its links", async () => {
    const store = makeStore(
      [
        task('Top', { type: 'group' }),
        task('S2', { parentId: 'Top', order: 3 }),
        task('G', { type: 'group', parentId: 'Top', order: 2 }),
        task('S1', { parentId: 'Top', order: 1 }),
        task('A', { parentId: 'G', order: 2 }),
        task('B', { parentId: 'G', order: 1 }),
      ],
      [link('L1', 'G', 'Top'), link('L2', 'A', 'B')],
    );
    api.moveTask.mockResolvedValue(task('x'));
    api.deleteTask.mockResolvedValue(undefined);
    api.listTasks.mockResolvedValue([task('fresh')]);

    expect(await store.getState().releaseGroup('G')).toBe(true);

    // G was second in Top (S1, G, S2): B and A take its place, before S2.
    expect(api.moveTask.mock.calls).toEqual([
      ['B', 'Top', 1],
      ['A', 'Top', 2],
    ]);
    expect(api.deleteTask).toHaveBeenCalledWith('G');
    expect(store.getState().tasks.map((t) => t.id)).toEqual(['fresh']);
    expect(store.getState().dependencies.map((l) => l.id)).toEqual(['L2']);
    expect(toasts()).toEqual(['success: Group released']);
  });

  it('when it fails half way, shows what the server has and says so', async () => {
    const store = makeStore([task('G', { type: 'group' }), task('A', { parentId: 'G' })]);
    api.moveTask.mockRejectedValue(new ApiError('The server ran into a problem.', 500));

    expect(await store.getState().releaseGroup('G')).toBe(false);

    expect(api.deleteTask).not.toHaveBeenCalled();
    expect(api.listTasks).toHaveBeenCalled();
    expect(store.getState().tasksBusy).toBe(false);
    expect(toasts()).toEqual(["error: Couldn't release the group"]);
  });

  it('does nothing for a task that is not a group', async () => {
    const store = makeStore([task('A')]);
    expect(await store.getState().releaseGroup('A')).toBe(false);
    expect(api.deleteTask).not.toHaveBeenCalled();
  });
});

describe('setTasksPriority', () => {
  it('shows the new priority of every task and says how many', async () => {
    const store = makeStore([task('A'), task('B')]);
    api.updateTask.mockImplementation((id, body) =>
      Promise.resolve(task(id, { priority: body.priority! })),
    );

    expect(await store.getState().setTasksPriority(['A', 'B'], 'high')).toBe(true);

    expect(store.getState().tasks.map((t) => t.priority)).toEqual(['high', 'high']);
    expect(toasts()).toEqual(['success: Priority changed for 2 tasks']);
  });

  it('when some fail, shows those that were saved and says not all were', async () => {
    const store = makeStore([task('A'), task('B')]);
    api.updateTask.mockImplementation((id, body) =>
      id === 'B'
        ? Promise.reject(new ApiError('Task not found', 404))
        : Promise.resolve(task(id, { priority: body.priority! })),
    );

    expect(await store.getState().setTasksPriority(['A', 'B'], 'high')).toBe(false);

    expect(store.getState().tasks.map((t) => t.priority)).toEqual(['high', 'medium']);
    expect(store.getState().tasksBusy).toBe(false);
    expect(toasts()).toEqual(["error: Couldn't change the priority of every task"]);
  });
});
