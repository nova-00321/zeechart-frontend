// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { dependenciesApi } from '../../../shared/test/api-mocks';
import { eventsApi } from '../../../shared/test/api-mocks';
import { tasksApi } from '../../../shared/test/api-mocks';
import type { Dependency, Task } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import { useToastStore } from '../../../shared/store/toast-store';
import ChartBoard from './ChartBoard';
import { taskAtPoint } from '../lib/konva-patches/chart-konva';
import {
  dateInCenter,
  isEmptyGrid,
  scrollDateToCenter,
  scrollToX,
} from '../lib/interactions/chart-scroll';
import { tableWidth } from '../lib/layout/chart-dimensions';
import { dayWidth } from '../lib/layout/chart-view';

// What the chart does, seen from outside: from what it gives the chart library (options and the 13
// handlers) and what it shows around it. The library draws on a canvas, which jsdom doesn't have,
// so a stand-in takes its place and records what it was given. Written for #64 against the chart
// before it was split into hooks, so the split can't change what it does.

/** What the stand-in chart was last given, and its handle (jumpTo, getInstance). */
const chart = {
  props: {} as Record<string, unknown> & { options?: { data: unknown[] } },
  jumpTo: vi.fn(),
  /** The library's instance, as far as the chart's helpers use it without a canvas. */
  instance: { render: vi.fn(), getDataById: vi.fn() },
};
// Only its component is used at run time (the rest are types); the real one draws on a canvas.
vi.mock('@xpyjs/gantt-react', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    XGanttReact: forwardRef((props: Record<string, unknown>, ref) => {
      chart.props = props as typeof chart.props;
      useImperativeHandle(ref, () => ({ jumpTo: chart.jumpTo, getInstance: () => chart.instance }));
      return <div data-testid="gantt" />;
    }),
  };
});
vi.mock('@xpyjs/gantt-react/style.css', () => ({}));
// Its canvas patches need the real library internals (tested in chart-library-guard.spec.ts).
vi.mock('../lib/konva-patches/chart-konva', async (original) => ({
  ...(await original<object>()),
  installChartPatches: () => undefined,
  taskAtPoint: vi.fn(() => null),
}));
vi.mock('../lib/interactions/chart-scroll', async (original) => ({
  ...(await original<object>()),
  isEmptyGrid: vi.fn(() => false),
  scrollToX: vi.fn(),
  dateInCenter: vi.fn(),
  scrollDateToCenter: vi.fn(),
  layoutNow: vi.fn(),
}));
vi.mock(
  '../../../shared/api',
  async () => (await import('../../../shared/test/api-mocks')).apiModule,
);

const PROJECT = 'project-1';
const task = (id: string, fields: Partial<Task> = {}): Task =>
  ({
    id,
    name: id,
    description: null,
    type: 'task',
    parentId: null,
    order: 1,
    startDate: '2026-11-02',
    endDate: '2026-11-06',
    progress: 0,
    priority: 'medium',
    color: '#2a78d6',
    projectId: PROJECT,
    version: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...fields,
  }) as Task;
const link = (id: string, from: string, to: string) =>
  ({
    id,
    fromTaskId: from,
    toTaskId: to,
    type: 'FS',
    lagDays: 0,
    projectId: PROJECT,
  }) as Dependency;

/** The chart on PROJECT, owned by the user, showing `tasks` and `links`. */
const renderChart = (
  tasks: Task[] = [task('A'), task('B', { order: 2 })],
  links: Dependency[] = [],
  wrap: (node: ReactNode) => ReactNode = (node) => node,
) => {
  useAppStore.setState({
    projects: [{ id: PROJECT, name: 'Launch', role: 'owner', archived: false }] as never,
    selectedProjectId: PROJECT,
    tasks,
    dependencies: links,
    tasksProjectId: PROJECT,
    tasksStatus: 'ready',
  });
  return { user: userEvent.setup(), ...render(<>{wrap(<ChartBoard />)}</>) };
};
const handler = <T extends (...args: never[]) => unknown>(name: string) => chart.props[name] as T;
const mouse = (fields: Partial<MouseEvent> = {}) =>
  ({ clientX: 10, clientY: 20, timeStamp: 1, preventDefault: vi.fn(), ...fields }) as MouseEvent;
const itemOf = (task: Task) => ({ id: task.id, task, children: [], outline: '1' });
const toastTitles = () => useToastStore.getState().toasts.map((toast) => toast.title);

/** The frame's size in jsdom (which lays nothing out): what the chart measures. */
let frameHeight = 0;
let frameWidth = 0;
/** What is watching an element's size: told when resizeFrame changes it. */
const resizeWatchers = new Set<() => void>();
/** The window resized: the frame has a new size, and whatever watches it hears so. */
const resizeFrame = (width: number) =>
  act(() => {
    frameWidth = width;
    resizeWatchers.forEach((watcher) => watcher());
  });
beforeAll(() => {
  globalThis.ResizeObserver = class {
    private readonly watcher: () => void;
    constructor(callback: () => void) {
      this.watcher = () => callback();
    }
    observe() {
      resizeWatchers.add(this.watcher);
    }
    unobserve() {}
    disconnect() {
      resizeWatchers.delete(this.watcher);
    }
  } as never;
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => undefined;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as never;
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute('aria-label') === 'Timeline' ? frameHeight : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute('aria-label') === 'Timeline' ? frameWidth : 0;
    },
  });
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  useAppStore.setState(useAppStore.getInitialState(), true);
  useToastStore.setState({ toasts: [] });
  chart.props = {};
  frameHeight = 0;
  frameWidth = 0;
  eventsApi.listEvents.mockResolvedValue([]);
  tasksApi.listTasks.mockReturnValue(new Promise(() => undefined));
  dependenciesApi.listDependencies.mockResolvedValue([]);
  document.body.style.overflow = '';
});
afterEach(() => vi.useRealTimers());

/** The chart's 13 handlers, the ones the library binds once when it mounts. */
const LIBRARY_HANDLERS = [
  'onClickSlider',
  'onDoubleClickSlider',
  'onContextMenuSlider',
  'onContextMenuRow',
  'onDragRow',
  'onEnterSlider',
  'onHoverSlider',
  'onLeaveSlider',
  'onMove',
  'onCreateLink',
  'onSelectLink',
  'onContextMenuLink',
  'onError',
];

describe('what the chart is given', () => {
  it("fills the frame with empty rows under the tasks, from the frame's height", () => {
    frameHeight = 48 + 44 * 6; // the header, and six rows
    renderChart([task('A')]);
    // The Events row, the task, empty rows up to the six that fit, and the end marker.
    expect(chart.props.options!.data).toHaveLength(1 + 1 + (6 - 1 - 2) + 1);
  });

  it('gives the library the same 13 handler functions, whatever changes (it binds them once)', () => {
    renderChart();
    const first = LIBRARY_HANDLERS.map((name) => chart.props[name]);
    expect(first.every((fn) => typeof fn === 'function')).toBe(true);
    act(() => {
      useAppStore.setState({ halfRows: true, zoom: 3, tasks: [task('A', { name: 'Renamed' })] });
    });
    act(() => useAppStore.getState().setChartLocked(true));
    const later = LIBRARY_HANDLERS.map((name) => chart.props[name]);
    expect(later.map((fn, i) => fn === first[i])).toEqual(LIBRARY_HANDLERS.map(() => true));
  });

  it("loads the open project's events", async () => {
    renderChart();
    await waitFor(() => expect(eventsApi.listEvents).toHaveBeenCalledWith(PROJECT));
  });
});

describe('jump to today', () => {
  it('happens once, when the tasks are there', () => {
    vi.useFakeTimers();
    renderChart();
    act(() => vi.advanceTimersByTime(200));
    expect(chart.jumpTo).toHaveBeenCalledTimes(1);
  });

  it('happens in StrictMode too (development), once', () => {
    vi.useFakeTimers();
    renderChart(undefined, undefined, (node) => <StrictMode>{node}</StrictMode>);
    act(() => vi.advanceTimersByTime(200));
    expect(chart.jumpTo).toHaveBeenCalledTimes(1);
  });
});

describe('a new range', () => {
  it('shows its beginning; opening the chart (StrictMode too) does not scroll anywhere', () => {
    renderChart(undefined, undefined, (node) => <StrictMode>{node}</StrictMode>);
    expect(scrollToX).not.toHaveBeenCalled();
    act(() =>
      useAppStore.getState().setVisibleRange({ startTime: '2026-12-01', endTime: '2027-01-31' }),
    );
    expect(scrollToX).toHaveBeenCalledTimes(1);
    expect(vi.mocked(scrollToX).mock.calls[0]![1]).toBe(0);
  });
});

describe('full screen', () => {
  it('covers the window, and Esc gives it back', async () => {
    const { user } = renderChart();
    const section = screen.getByRole('region', { name: 'Chart' });
    await user.click(screen.getByRole('button', { name: 'Show the chart full screen' }));
    expect(section.className).toContain('fixed inset-0');
    expect(document.body.style.overflow).toBe('hidden');

    await user.keyboard('{Escape}');
    expect(section.className).not.toContain('fixed inset-0');
    expect(document.body.style.overflow).toBe('');
  });
});

describe('selecting bars', () => {
  it('a click selects the task; with Ctrl it adds or takes away', () => {
    const [a, b] = [task('A'), task('B', { order: 2 })];
    renderChart([a, b]);
    const click = handler<(event: MouseEvent, item: unknown) => void>('onClickSlider');
    act(() => click(mouse(), itemOf(a)));
    expect(useAppStore.getState().checkedTaskIds).toEqual(['A']);
    act(() => click(mouse({ ctrlKey: true }), itemOf(b)));
    expect(useAppStore.getState().checkedTaskIds).toEqual(['A', 'B']);
    act(() => click(mouse({ ctrlKey: true }), itemOf(a)));
    expect(useAppStore.getState().checkedTaskIds).toEqual(['B']);
  });

  it('a click on empty chart lets go of them; the click that ends a drag does not', () => {
    renderChart();
    useAppStore.getState().setCheckedTaskIds(['A']);
    const frame = screen.getByLabelText('Timeline');
    const canvas = document.createElement('canvas');
    frame.appendChild(canvas);

    fireEvent.mouseDown(canvas, { clientX: 10, clientY: 10 });
    fireEvent.click(canvas, { clientX: 60, clientY: 10 });
    expect(useAppStore.getState().checkedTaskIds).toEqual(['A']);

    fireEvent.mouseDown(canvas, { clientX: 10, clientY: 10 });
    fireEvent.click(canvas, { clientX: 11, clientY: 10 });
    expect(useAppStore.getState().checkedTaskIds).toEqual([]);
  });

  it('a double-click opens the editor; not while locked', async () => {
    const a = task('A');
    renderChart([a]);
    const open = () =>
      act(() =>
        handler<(e: MouseEvent, i: unknown) => void>('onDoubleClickSlider')(mouse(), itemOf(a)),
      );
    act(() => useAppStore.getState().setChartLocked(true));
    open();
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => useAppStore.getState().setChartLocked(false));
    open();
    expect(await screen.findByRole('dialog', { name: 'Edit Task' })).toBeTruthy();
  });

  it('a double tap on a bar opens the editor; a single tap does not', async () => {
    vi.mocked(taskAtPoint).mockReturnValue('A');
    renderChart([task('A')]);
    const frame = screen.getByLabelText('Timeline');
    const tap = (at: number) => {
      fireEvent.touchStart(frame, { touches: [{ clientX: 5, clientY: 5 }], timeStamp: at });
      fireEvent.touchEnd(frame, {
        touches: [],
        changedTouches: [{ clientX: 5, clientY: 5 }],
        timeStamp: at + 50,
      });
    };
    tap(1000);
    expect(screen.queryByRole('dialog')).toBeNull();
    tap(1200);
    expect(await screen.findByRole('dialog', { name: 'Edit Task' })).toBeTruthy();
  });
});

describe('dragging bars', () => {
  it('saves the dates the bar was dropped on', () => {
    const moveTasks = vi
      .spyOn(useAppStore.getState(), 'moveTasks')
      .mockImplementation(() => undefined);
    useAppStore.setState({ moveTasks });
    const a = task('A');
    renderChart([a]);
    act(() =>
      handler<(changes: unknown[]) => void>('onMove')([
        { row: { ...itemOf(a), startTime: '2026-11-09', endTime: '2026-11-13' } },
      ]),
    );
    expect(moveTasks).toHaveBeenCalledWith([
      { id: 'A', startDate: '2026-11-09', endDate: '2026-11-13' },
    ]);
  });

  it("says so, and saves nothing, when the drop's dates can't be read", () => {
    const moveTasks = vi.fn();
    useAppStore.setState({ moveTasks });
    const a = task('A');
    renderChart([a]);
    act(() => handler<(changes: unknown[]) => void>('onMove')([{ row: { ...itemOf(a) } }]));
    expect(moveTasks).not.toHaveBeenCalled();
    expect(toastTitles()).toEqual(["Couldn't read the new dates"]);
  });
});

describe('the right-click menu', () => {
  it('on a bar: deletes one task at once; a group asks first', async () => {
    tasksApi.deleteTask.mockResolvedValue(undefined);
    const [a, group, inside] = [
      task('A'),
      task('G', { type: 'group', order: 2 }),
      task('C', { parentId: 'G' }),
    ];
    const { user } = renderChart([a, group, inside]);
    const open = handler<(e: MouseEvent, i: unknown) => void>('onContextMenuSlider');

    act(() => open(mouse(), itemOf(a)));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(tasksApi.deleteTask).toHaveBeenCalledWith('A'));

    act(() => open(mouse(), itemOf(group)));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    expect(await screen.findByRole('dialog', { name: 'Delete this task?' })).toBeTruthy();
  });

  it('on empty grid: adds a task on that day', async () => {
    vi.mocked(isEmptyGrid).mockReturnValue(true);
    tasksApi.createTask.mockResolvedValue(task('N'));
    const { user } = renderChart();
    act(() =>
      handler<(e: MouseEvent, row: unknown, time: unknown) => void>('onContextMenuRow')(
        mouse(),
        null,
        { format: () => '2026-11-20' },
      ),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'New task here' }));
    await waitFor(() =>
      expect(tasksApi.createTask).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'task', startDate: '2026-11-20', endDate: '2026-11-26' }),
      ),
    );
  });
});

describe('links', () => {
  it('a selected line opens its control; Delete removes it; Esc lets go of it', async () => {
    dependenciesApi.deleteDependency.mockResolvedValue(undefined);
    const { user } = renderChart([task('A'), task('B', { order: 2 })], [link('L1', 'A', 'B')]);
    const select = handler<(add: unknown, cancel: unknown, all: unknown[]) => void>('onSelectLink');

    act(() => select({ id: 'L1' }, null, [{ id: 'L1' }]));
    expect(await screen.findByRole('dialog', { name: 'Link' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Link' })).toBeNull());
    // Let go: Delete does nothing now.
    await user.keyboard('{Delete}');
    expect(dependenciesApi.deleteDependency).not.toHaveBeenCalled();

    act(() => select({ id: 'L1' }, null, [{ id: 'L1' }]));
    await user.keyboard('{Delete}');
    await waitFor(() => expect(dependenciesApi.deleteDependency).toHaveBeenCalledWith('L1'));
  });

  it('a link the chart refuses says why', async () => {
    renderChart();
    act(() => handler<(type: string) => void>('onError')('LINK_CYCLE'));
    expect(
      await screen.findByText('That link would make the tasks wait for each other.'),
    ).toBeTruthy();
  });
});

describe('locking', () => {
  it('closes what edits: the menu, and the editor', async () => {
    const a = task('A');
    renderChart([a]);
    act(() =>
      handler<(e: MouseEvent, i: unknown) => void>('onContextMenuSlider')(mouse(), itemOf(a)),
    );
    expect(await screen.findByRole('menu')).toBeTruthy();
    act(() => useAppStore.getState().setChartLocked(true));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());

    act(() => useAppStore.getState().setChartLocked(false));
    act(() =>
      handler<(e: MouseEvent, i: unknown) => void>('onDoubleClickSlider')(mouse(), itemOf(a)),
    );
    expect(await screen.findByRole('dialog', { name: 'Edit Task' })).toBeTruthy();
    act(() => useAppStore.getState().setChartLocked(true));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

// #65: a new options object makes the library draw the whole chart anew. Resizing the window must
// not give it one unless the width of a day really changes (the library fits its canvas itself).
describe('resizing the window', () => {
  /** The width the timeline has in a frame `width` wide (the task list takes the rest). */
  const timeline = (width: number) => width - tableWidth();
  const options = () => chart.props.options;

  it('at the default zoom: the library keeps the same options, so the chart is not drawn anew', () => {
    frameWidth = 1600;
    renderChart();
    const first = options();
    for (const width of [1500, 1400, 1200, 1000, 1800, 1600]) resizeFrame(width);
    expect(options()).toBe(first);
  });

  it('zoomed out: new options only when the (rounded) width of a day changes', () => {
    // A width where a few pixels more keep the same day width once rounded (most widths do).
    const start = Array.from({ length: 200 }, (_, i) => 1500 + i).find(
      (width) => dayWidth(0, timeline(width)) === dayWidth(0, timeline(width + 4)),
    )!;
    frameWidth = start;
    renderChart();
    act(() => useAppStore.getState().setZoom(0));
    const wide = options();
    resizeFrame(start + 4);
    expect(options()).toBe(wide);
    // Half as wide: a year still fits, with narrower days.
    resizeFrame(800);
    expect(options()).not.toBe(wide);
    expect(JSON.stringify(options())).toContain(`"cellWidth":${dayWidth(0, timeline(800)) * 30.4}`);
  });

  it('events loaded again unchanged: the same options (only where the range starts counts)', () => {
    renderChart();
    const first = options();
    act(() => useAppStore.setState({ events: [] }));
    act(() => useAppStore.setState({ events: [] }));
    expect(options()).toBe(first);
  });

  it('a zoom step that keeps the rounded day width still keeps the middle day, then forgets it', () => {
    frameWidth = 1600;
    // Two zoom steps whose day widths round the same (found, so the test says if there are none).
    const width = timeline(1600);
    const step = Array.from({ length: 99 }, (_, zoom) => zoom).find(
      (zoom) => dayWidth(zoom, width) === dayWidth(zoom + 1, width),
    );
    expect(step).toBeDefined();
    vi.mocked(dateInCenter).mockReturnValue({ day: 'the middle day' } as never);
    renderChart();
    act(() => useAppStore.getState().setZoom(step!));
    vi.mocked(scrollDateToCenter).mockClear();

    act(() => useAppStore.getState().setZoom(step! + 1));
    expect(scrollDateToCenter).toHaveBeenCalledTimes(1);
    // Later the window is resized and the day width changes: no jump back to that day.
    resizeFrame(700);
    expect(scrollDateToCenter).toHaveBeenCalledTimes(1);
  });
});
