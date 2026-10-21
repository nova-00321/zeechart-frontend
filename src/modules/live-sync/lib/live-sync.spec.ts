// @vitest-environment jsdom
import { act } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetVersions, versionOf } from '../../../shared/api/core/row-versions';
import { setToken } from '../../../shared/api/core/session';
import type { RowChanges, Task } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import { startLiveSync } from './live-sync';

// Another tab's change (#67): the message carries the rows it wrote (backend #75), and they are put
// into the store instead of loading the project again. Like a reload, they wait for a quiet moment
// (no drag held, no save of this tab out), and their versions count as seen only once shown.

/** A stand-in for the socket.io connection: the test sends what the server would. */
const socket = vi.hoisted(() => {
  const handlers = new Map<string, ((...args: unknown[]) => void)[]>();
  const fake = {
    connected: false,
    active: true,
    on(event: string, handler: (...args: unknown[]) => void) {
      handlers.set(event, [...(handlers.get(event) ?? []), handler]);
      return fake;
    },
    connect() {
      fake.connected = true;
      setTimeout(() => (handlers.get('connect') ?? []).forEach((handler) => handler()), 0);
      return fake;
    },
    disconnect() {
      fake.connected = false;
      return fake;
    },
    emit: () => fake,
    volatile: { emit: () => undefined },
    timeout: () => ({
      emit: (_event: string, _payload: unknown, done: (e: null, a: { ok: boolean }) => void) =>
        done(null, { ok: true }),
    }),
    /** The server sends `event`. */
    send(event: string, message: unknown) {
      (handlers.get(event) ?? []).forEach((handler) => handler(message));
    },
    reset() {
      handlers.clear();
      fake.connected = false;
    },
  };
  return fake;
});
vi.mock('socket.io-client', () => ({ io: () => socket }));

const PROJECT = 'project-1';
const task = (id: string, version: number, startDate: string): Task =>
  ({
    id,
    name: id,

    type: 'task',
    parentId: null,
    order: id === 'A' ? 1 : 2,
    startDate,
    endDate: startDate,
    progress: 0,
    priority: 'medium',
    color: '#3b82f6',
    projectId: PROJECT,
    version,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }) as Task;
const changed = (changes?: RowChanges, entity = 'task') => ({
  projectId: PROJECT,
  entity,
  action: 'update',
  id: 'A',
  ...(changes ? { changes } : {}),
});
const reloads = {
  refreshTasks: vi.fn(async () => true),
  refreshEvents: vi.fn(async () => true),
  refreshProjects: vi.fn(async () => true),
};
const starts = () =>
  useAppStore.getState().tasks.map((t) => `${t.id} ${t.startDate} v${t.version}`);
const later = (ms: number) => act(() => vi.advanceTimersByTime(ms));

let stop: () => void;
beforeAll(() => setToken('token'));
beforeEach(() => {
  vi.useFakeTimers();
  socket.reset();
  forgetVersions();
  Object.values(reloads).forEach((reload) => reload.mockClear());
  useAppStore.setState(useAppStore.getInitialState(), true);
  useAppStore.setState({
    ...reloads,
    selectedProjectId: PROJECT,
    liveSharing: true,
    tasks: [task('A', 1, '2026-10-01'), task('B', 1, '2026-10-06')],
    tasksProjectId: PROJECT,
    tasksStatus: 'ready',
  });
  stop = startLiveSync();
  vi.advanceTimersByTime(1);
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

const moveAandB: RowChanges = {
  tasks: { upsert: [task('A', 2, '2026-10-10'), task('B', 2, '2026-10-15')], delete: [] },
};

describe('a change from another tab, with its rows', () => {
  it('is put into the store after a quiet moment; nothing is loaded again', () => {
    socket.send('changed', changed(moveAandB));
    expect(starts()).toEqual(['A 2026-10-01 v1', 'B 2026-10-06 v1']);

    later(200);

    expect(starts()).toEqual(['A 2026-10-10 v2', 'B 2026-10-15 v2']);
    expect(reloads.refreshTasks).not.toHaveBeenCalled();
  });

  it('waits while a pointer is held (a drag); its versions count as seen only once shown', () => {
    window.dispatchEvent(new Event('pointerdown'));
    socket.send('changed', changed(moveAandB));
    later(1000);
    expect(starts()).toEqual(['A 2026-10-01 v1', 'B 2026-10-06 v1']);
    // A save made now is made from what is on screen (version 1), not from the message.
    expect(versionOf('B')).toBeUndefined();

    window.dispatchEvent(new Event('pointerup'));
    later(200);

    expect(starts()).toEqual(['A 2026-10-10 v2', 'B 2026-10-15 v2']);
    expect(versionOf('B')).toBe(2);
  });

  it('without rows (a restore, too many): loaded again, as before', () => {
    socket.send('changed', changed(undefined));
    later(200);
    expect(reloads.refreshTasks).toHaveBeenCalledTimes(1);
  });

  it('a kind about to be loaded anyway is left to that load (it has the newest)', () => {
    socket.send('changed', changed(undefined));
    socket.send('changed', changed(moveAandB));
    later(200);
    expect(reloads.refreshTasks).toHaveBeenCalledTimes(1);
    expect(starts()).toEqual(['A 2026-10-01 v1', 'B 2026-10-06 v1']);
  });

  it('events: put in (a new one in date order, a deleted one gone); nothing loaded', () => {
    const event = (id: string, startDate: string, version = 1) => ({
      id,
      name: id,
      color: '#e5484d',
      startDate,
      endDate: startDate,
      projectId: PROJECT,
      version,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    useAppStore.setState({
      events: [event('Kickoff', '2026-10-01'), event('Review', '2026-10-20')],
      eventsProjectId: PROJECT,
    });

    socket.send(
      'changed',
      changed({ events: { upsert: [event('Launch', '2026-10-10')], delete: ['Review'] } }, 'event'),
    );
    later(200);

    expect(useAppStore.getState().events.map((e) => e.id)).toEqual(['Kickoff', 'Launch']);
    expect(reloads.refreshEvents).not.toHaveBeenCalled();
  });

  it("the project's own fields: merged into its entry (your role in it stays); nothing loaded", () => {
    useAppStore.setState({
      projects: [
        { id: PROJECT, name: 'Plan', role: 'editor', archived: false, version: 3 },
      ] as never,
    });

    socket.send(
      'changed',
      changed(
        {
          project: { id: PROJECT, name: 'Plan 2', description: 'Q4', archived: true, version: 4 },
        },
        'project',
      ),
    );
    later(200);

    expect(useAppStore.getState().projects[0]).toMatchObject({
      name: 'Plan 2',
      description: 'Q4',
      archived: true,
      version: 4,
      role: 'editor',
    });
    expect(reloads.refreshProjects).not.toHaveBeenCalled();
  });

  it('a version saved changes no row ({}): nothing is loaded', () => {
    socket.send('changed', changed({}, 'version'));
    later(200);
    expect(reloads.refreshTasks).not.toHaveBeenCalled();
    expect(reloads.refreshEvents).not.toHaveBeenCalled();
    expect(reloads.refreshProjects).not.toHaveBeenCalled();
  });

  it('a late, older message about a row does not put it back', () => {
    socket.send('changed', changed(moveAandB));
    socket.send(
      'changed',
      changed({ tasks: { upsert: [task('B', 1, '2026-10-06')], delete: [] } }),
    );
    later(200);
    expect(starts()).toEqual(['A 2026-10-10 v2', 'B 2026-10-15 v2']);
  });
});
