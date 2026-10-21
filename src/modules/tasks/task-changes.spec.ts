import { beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import * as clientApi from '../../shared/api/core/client';
import { dependenciesApi } from '../../shared/test/api-mocks';
import { forgetVersions } from '../../shared/api/core/row-versions';
import { tasksApi } from '../../shared/test/api-mocks';
import type { Dependency, RowChanges, Task } from '../../shared/api/types';
import { createDependencySlice, type DependencySlice } from '../dependencies/dependency-slice';
import { createTaskSlice, type TaskSlice } from './task-slice';

// This tab's own edits (#67): the answer carries every row the write changed (backend #75: the
// linked tasks pushed, the groups fitted, the level numbered again), and they are put in, instead
// of loading the whole project again. Without them (too many to send), it loads, as before.

vi.mock('../../shared/api', async () => (await import('../../shared/test/api-mocks')).apiModule);

vi.mock('../../shared/api/core/client', async (original) => ({
  ...(await original<typeof clientApi>()),
  savesInFlight: vi.fn(() => false),
}));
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
    startDate: '2026-10-01',
    endDate: '2026-10-05',
    progress: 0,
    priority: 'medium',
    color: '#3b82f6',
    projectId: PROJECT,
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...fields,
  }) as Task;
const link = (id: string, fromTaskId: string, toTaskId: string): Dependency =>
  ({
    id,
    fromTaskId,
    toTaskId,
    type: 'FS',
    lagDays: 0,
    projectId: PROJECT,
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
  }) as Dependency;
/** A write's answer: its row, and the rows it changed (none: too many to send). */
const answer = <Row>(row: Row, changes?: RowChanges) => ({
  ...row,
  ...(changes ? { changes } : {}),
});

const makeStore = (tasks: Task[], dependencies: Dependency[] = []) => {
  const store = create<TaskSlice & DependencySlice>()((...a) => ({
    ...createTaskSlice(...a),
    ...createDependencySlice(...a),
  }));
  store.setState({ tasks, dependencies, tasksProjectId: PROJECT, tasksStatus: 'ready' });
  return store;
};
const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
const dates = (store: ReturnType<typeof makeStore>) =>
  store
    .getState()
    .tasks.map((t) => `${t.id} ${t.startDate.slice(5, 10)}..${t.endDate.slice(5, 10)}`);

// A, linked to B: moving A later pushes B (the server does).
const A = task('A', { order: 1 });
const B = task('B', { order: 2, startDate: '2026-10-06', endDate: '2026-10-08' });
const AB = link('L', 'A', 'B');
const movedA = task('A', { order: 1, startDate: '2026-10-10', endDate: '2026-10-14', version: 2 });
const pushedB = task('B', { order: 2, startDate: '2026-10-15', endDate: '2026-10-17', version: 2 });

beforeEach(() => {
  vi.resetAllMocks();
  forgetVersions();
  vi.mocked(clientApi.savesInFlight).mockReturnValue(false);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  api.listTasks.mockResolvedValue([movedA, pushedB]);
  linksApi.listDependencies.mockResolvedValue([AB]);
});

describe('own edits put in the rows their answer carries', () => {
  it('a date edit: the pushed successor is shown, nothing is loaded again', async () => {
    const store = makeStore([A, B], [AB]);
    api.updateTask.mockResolvedValue(
      answer(movedA, { tasks: { upsert: [movedA, pushedB], delete: [] } }) as never,
    );

    await store.getState().updateTask('A', { startDate: '2026-10-10', endDate: '2026-10-14' });

    expect(dates(store)).toEqual(['A 10-10..10-14', 'B 10-15..10-17']);
    expect(api.listTasks).not.toHaveBeenCalled();
    // The store keeps the row, not the answer's `changes`.
    expect(store.getState().tasks.some((t) => 'changes' in t)).toBe(false);
  });

  it('the same edit whose answer has no rows (too many): loaded again, as before', async () => {
    const store = makeStore([A, B], [AB]);
    api.updateTask.mockResolvedValue(answer(movedA) as never);

    await store.getState().updateTask('A', { startDate: '2026-10-10', endDate: '2026-10-14' });
    await settle();

    expect(api.listTasks).toHaveBeenCalledTimes(1);
    expect(dates(store)).toEqual(['A 10-10..10-14', 'B 10-15..10-17']);
  });

  it('a drag on the chart: once its saves answered, their rows are put in, nothing loaded', async () => {
    const store = makeStore([A, B], [AB]);
    api.updateTask.mockResolvedValue(
      answer(movedA, { tasks: { upsert: [movedA, pushedB], delete: [] } }) as never,
    );

    store.getState().moveTasks([{ id: 'A', startDate: '2026-10-10', endDate: '2026-10-14' }]);
    await settle();

    expect(dates(store)).toEqual(['A 10-10..10-14', 'B 10-15..10-17']);
    expect(api.listTasks).not.toHaveBeenCalled();
  });

  it('a drag while another save of this tab is out: loaded again instead (no flash back)', async () => {
    const store = makeStore([A, B], [AB]);
    api.updateTask.mockResolvedValue(
      answer(movedA, { tasks: { upsert: [movedA, pushedB], delete: [] } }) as never,
    );
    vi.mocked(clientApi.savesInFlight).mockReturnValue(true);

    store.getState().moveTasks([{ id: 'A', startDate: '2026-10-10', endDate: '2026-10-14' }]);
    await settle();

    expect(api.listTasks).toHaveBeenCalled();
  });

  it('a move in the list: the level numbered again comes in the answer', async () => {
    const C = task('C', { order: 3 });
    const store = makeStore([A, B, C]);
    const renumbered = [
      task('C', { order: 1, version: 2 }),
      task('A', { order: 2, version: 1 }),
      task('B', { order: 3, version: 1 }),
    ];
    api.moveTask.mockResolvedValue(
      answer(renumbered[0]!, { tasks: { upsert: renumbered, delete: [] } }) as never,
    );

    expect(await store.getState().moveTaskTo('C', null, 0)).toBe(true);

    expect(store.getState().tasks.map((t) => `${t.id}${t.order}`)).toEqual(['C1', 'A2', 'B3']);
    expect(api.listTasks).not.toHaveBeenCalled();
  });

  it('a new link: the successor the server pushed is shown, nothing loaded', async () => {
    const store = makeStore([A, task('B', { order: 2 })]);
    linksApi.createDependency.mockResolvedValue(
      answer(AB, {
        dependencies: { upsert: [AB], delete: [] },
        tasks: { upsert: [pushedB], delete: [] },
      }) as never,
    );

    expect(await store.getState().createDependency('A', 'B')).toBeNull();
    await settle();

    expect(store.getState().dependencies.map((l) => l.id)).toEqual(['L']);
    expect(dates(store)[1]).toBe('B 10-15..10-17');
    expect(api.listTasks).not.toHaveBeenCalled();
  });

  it('a task deleted here is not brought back by a late message about it', async () => {
    const store = makeStore([A, B]);
    api.deleteTask.mockResolvedValue(undefined);
    await store.getState().deleteTasks(['B']);

    store.getState().applyTaskChanges(PROJECT, { tasks: { upsert: [pushedB], delete: [] } });

    expect(store.getState().tasks.map((t) => t.id)).toEqual(['A']);
  });

  it("another project's rows are not put into this one's list", () => {
    const store = makeStore([A, B]);
    store.getState().applyTaskChanges('project-2', { tasks: { upsert: [], delete: ['A'] } });
    expect(store.getState().tasks.map((t) => t.id)).toEqual(['A', 'B']);
  });
});
