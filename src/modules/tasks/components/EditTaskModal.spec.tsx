// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tasksApi } from '../../../shared/test/api-mocks';
import type { Task } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import EditTaskModal from './EditTaskModal';

// A group's progress in the edit dialog (#102): it is the average of its tasks, kept by the server
// (backend #80), so it is shown, not typed, and never sent. A task's is edited as before.

vi.mock(
  '../../../shared/api',
  async () => (await import('../../../shared/test/api-mocks')).apiModule,
);

const PROJECT = 'project-1';
const row = (id: string, fields: Partial<Task> = {}): Task =>
  ({
    id,
    name: id,
    type: 'task',
    parentId: null,
    order: 1,
    startDate: '2026-11-02',
    endDate: '2026-11-06',
    progress: 0,
    priority: 'medium',
    color: '#2a78d6',
    description: null,
    projectId: PROJECT,
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...fields,
  }) as Task;

const GROUP = row('Phase', { type: 'group', progress: 60 });
const A = row('A', { parentId: 'Phase', progress: 40 });
const B = row('B', { parentId: 'Phase', progress: 80 });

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
  useAppStore.setState(useAppStore.getInitialState(), true);
  useAppStore.setState({
    projects: [{ id: PROJECT, name: 'Launch', role: 'owner', archived: false }] as never,
    selectedProjectId: PROJECT,
    tasksProjectId: PROJECT,
    tasksStatus: 'ready',
    tasks: [GROUP, A, B],
    dependencies: [],
  });
  tasksApi.updateTask.mockImplementation((id: string, patch: object) =>
    Promise.resolve({ ...[GROUP, A, B].find((t) => t.id === id), ...patch }),
  );
});

const open = (task: Task) => {
  const user = userEvent.setup();
  const view = render(<EditTaskModal task={task} onClose={() => undefined} />);
  /** The row changed on the server meanwhile: its opener gives the dialog the new one. */
  const live = (next: Task) =>
    view.rerender(<EditTaskModal task={next} onClose={() => undefined} />);
  return Object.assign(user, { live });
};
const progressField = () => screen.getByLabelText(/^Progress/);

describe("a group's progress in the edit dialog (#102)", () => {
  it('is shown read-only, as the average of its tasks', () => {
    open(GROUP);
    expect(progressField()).toHaveProperty('readOnly', true);
    expect(progressField()).toHaveProperty('value', '60');
    expect(screen.getByText('The average of its tasks')).toBeTruthy();
  });

  it("follows the group's progress while the dialog is open (a task changed meanwhile)", () => {
    const user = open(GROUP);
    // The server sent the group's new average (a task moved on): the field shows it.
    user.live({ ...GROUP, progress: 75 });
    expect(progressField()).toHaveProperty('value', '75');
  });

  it('is never sent when the group is saved', async () => {
    const user = open(GROUP);
    const name = screen.getByLabelText('Task name');
    await user.clear(name);
    await user.type(name, 'Phase 2');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await vi.waitFor(() => expect(tasksApi.updateTask).toHaveBeenCalled());
    const [, patch] = tasksApi.updateTask.mock.calls[0] as [string, Record<string, unknown>];
    expect(patch).toEqual({ name: 'Phase 2' });
  });

  it('a task made a group in the dialog sends no progress, even one typed before (#102)', async () => {
    tasksApi.changeTaskType.mockImplementation((id: string, type: string) =>
      Promise.resolve({ ...A, id, type }),
    );
    const user = open(A);
    await user.clear(progressField());
    await user.type(progressField(), '55');
    await user.click(screen.getByRole('radio', { name: 'Group' }));
    // The field is now the group's average, shown, not typed.
    expect(progressField()).toHaveProperty('readOnly', true);
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await vi.waitFor(() => expect(tasksApi.changeTaskType).toHaveBeenCalledWith('A', 'group'));
    // The server refuses a group's progress (400): nothing more is sent.
    expect(tasksApi.updateTask.mock.calls.filter(([, patch]) => 'progress' in patch)).toEqual([]);
  });

  it('a task switched to Group shows 0%, what the server will set (it holds no tasks yet)', async () => {
    const user = open(A); // 40%
    await user.click(screen.getByRole('radio', { name: 'Group' }));
    expect(progressField()).toHaveProperty('value', '0');
    expect(screen.getByText('The average of its tasks')).toBeTruthy();
  });

  it('a group switched to Task starts from its progress now, so what is shown is what is kept', async () => {
    tasksApi.changeTaskType.mockImplementation((id: string, type: string) =>
      Promise.resolve({ ...GROUP, id, type, progress: 75 }),
    );
    // A group with nothing in it can become a task.
    useAppStore.setState({ tasks: [GROUP] });
    const user = open(GROUP); // 60%
    user.live({ ...GROUP, progress: 75 }); // a teammate's task moved the average meanwhile
    await user.click(screen.getByRole('radio', { name: 'Task' }));
    expect(progressField()).toHaveProperty('readOnly', false);
    expect(progressField()).toHaveProperty('value', '75');
  });

  it('made a group by someone else while open: a typed progress is not sent (it would be refused)', async () => {
    const user = open(A);
    await user.clear(progressField());
    await user.type(progressField(), '55');
    // Someone dropped a task onto A meanwhile: it is a group now (this dialog's type is unchanged).
    user.live({ ...A, type: 'group', progress: 30 });
    expect(progressField()).toHaveProperty('readOnly', true);
    expect(progressField()).toHaveProperty('value', '30');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(tasksApi.updateTask.mock.calls.filter(([, patch]) => 'progress' in patch)).toEqual([]);
  });

  it("a task's progress is still typed in, and sent", async () => {
    const user = open(A);
    expect(progressField()).toHaveProperty('readOnly', false);
    await user.clear(progressField());
    await user.type(progressField(), '55');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await vi.waitFor(() => expect(tasksApi.updateTask).toHaveBeenCalled());
    expect(tasksApi.updateTask.mock.calls[0]).toEqual(['A', { progress: 55 }]);
  });
});

describe('a long task name in the edit dialog (#104)', () => {
  // A name from before the 40-character limit (backend #81), which the server still keeps.
  const LONG = row('Long', { name: 'z'.repeat(60) });
  const openLong = () => {
    useAppStore.setState({ tasks: [GROUP, A, B, LONG] });
    return open(LONG);
  };

  it('saves another field without sending the old name, so the server does not refuse it', async () => {
    const user = openLong();
    await user.clear(progressField());
    await user.type(progressField(), '30');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await vi.waitFor(() => expect(tasksApi.updateTask).toHaveBeenCalled());
    expect(tasksApi.updateTask.mock.calls[0]).toEqual(['Long', { progress: 30 }]);
  });

  it('shows the limit and does not save when the old name is changed but still too long', async () => {
    const user = openLong();
    await user.type(screen.getByLabelText('Task name'), '{Backspace}');

    expect(screen.getByText('Use at most 40 characters.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save Changes' })).toHaveProperty('disabled', true);
    expect(tasksApi.updateTask).not.toHaveBeenCalled();
  });

  it('stops typing at 40 characters', () => {
    open(A);
    expect(screen.getByLabelText('Task name').getAttribute('maxlength')).toBe('40');
  });
});
