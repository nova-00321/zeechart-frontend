// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, memo, type FunctionComponent } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { dependenciesApi } from '../../../shared/test/api-mocks';
import { tasksApi } from '../../../shared/test/api-mocks';
import type { Task } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import TaskBoard from './TaskBoard';
import type * as TaskRowModule from './TaskRow';
import type { TaskRowProps } from './TaskRow';

// The task board's rows (#66): TaskRow is memo, so what the board gives a row must stay the same
// from one render to the next; checking one task then draws only that row again. And a row's
// actions still act on the tasks checked at that moment.

/** How many times each task's row was drawn. */
const draws = new Map<string, number>();
vi.mock('./TaskRow', async (original) => {
  const actual = await original<typeof TaskRowModule>();
  const Row = (actual.default as unknown as { type: FunctionComponent<TaskRowProps> }).type;
  const Counted = (props: TaskRowProps) => {
    draws.set(props.task.id, (draws.get(props.task.id) ?? 0) + 1);
    return createElement(Row, props);
  };
  return { ...actual, default: memo(Counted) };
});
vi.mock(
  '../../../shared/api',
  async () => (await import('../../../shared/test/api-mocks')).apiModule,
);

const PROJECT = 'project-1';
const task = (n: number): Task =>
  ({
    id: `t${n}`,
    name: `Task ${n}`,
    type: 'task',
    parentId: null,
    order: n,
    startDate: '2026-11-02',
    endDate: '2026-11-06',
    progress: 0,
    priority: 'medium',
    color: '#2a78d6',
    projectId: PROJECT,
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }) as Task;
const TASKS = Array.from({ length: 12 }, (_, i) => task(i + 1));

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => undefined;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
});

beforeEach(() => {
  draws.clear();
  useAppStore.setState(useAppStore.getInitialState(), true);
  useAppStore.setState({
    projects: [{ id: PROJECT, name: 'Launch', role: 'owner', archived: false }] as never,
    selectedProjectId: PROJECT,
  });
  tasksApi.listTasks.mockResolvedValue(TASKS);
  dependenciesApi.listDependencies.mockResolvedValue([]);
});

const renderBoard = async () => {
  const user = userEvent.setup();
  render(<TaskBoard />);
  await screen.findByRole('checkbox', { name: 'Select Task 12' });
  return user;
};

describe('TaskBoard rows', () => {
  it('checking one task draws only its row again (TaskRow is memo)', async () => {
    const user = await renderBoard();
    draws.clear();

    await user.click(screen.getByRole('checkbox', { name: 'Select Task 3' }));

    expect([...draws.keys()]).toEqual(['t3']);
  });

  it('checking more, then unchecking: still only the row that changed each time', async () => {
    const user = await renderBoard();
    await user.click(screen.getByRole('checkbox', { name: 'Select Task 1' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select Task 2' }));
    draws.clear();

    await user.click(screen.getByRole('checkbox', { name: 'Select Task 1' }));

    expect([...draws.keys()]).toEqual(['t1']);
    expect(useAppStore.getState().checkedTaskIds).toEqual(['t2']);
  });

  it("a row's Delete takes the tasks checked at that moment, not when the row was drawn", async () => {
    const user = await renderBoard();
    await user.click(screen.getByRole('checkbox', { name: 'Select Task 1' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select Task 2' }));
    // Checked from elsewhere (a bar clicked on the chart): no row of the board was drawn for it.
    act(() => useAppStore.getState().setCheckedTaskIds(['t1', 't2', 't5']));

    await user.click(screen.getByRole('button', { name: 'Delete Task 1' }));

    expect(await screen.findByRole('dialog', { name: 'Delete 3 tasks?' })).toBeTruthy();
  });

  it("an unchecked row's Delete takes only that task", async () => {
    const user = await renderBoard();
    await user.click(screen.getByRole('checkbox', { name: 'Select Task 1' }));

    await user.click(screen.getByRole('button', { name: 'Delete Task 4' }));

    expect(await screen.findByRole('dialog', { name: 'Delete this task?' })).toBeTruthy();
  });
});
