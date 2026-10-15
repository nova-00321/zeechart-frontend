import type Konva from 'konva';
import { isFiller, type ChartItem } from '../layout/chart-data';
import { scrollLeftOf, scrollTopOf, scrollToPosition } from './chart-scroll';

// Dragging a bar up or down puts its task in another place, like dragging its row in the list.
// The chart only moves bars sideways (their dates), so this watches a bar drag: once the pointer
// has gone half a row up or down, and more up or down than sideways, the date drag is stopped
// (the caller drops the dates it reports) and the pointer now picks a place among the rows. A line
// shows "before" or "after" a row, a box "into" it (the same zones as the list: the top and bottom
// quarters of a row, and its middle; a milestone holds no tasks, so it has only before and after).
// Everything is guarded: if the library changes and a piece is missing, bars only move sideways.

/** Where the task goes: its group (null: the top level) and its index among that level's tasks. */
export interface ReorderPlace {
  parentId: string | null;
  index: number;
}

interface TaskNode {
  id: string;
  data: unknown;
  parent?: TaskNode;
  children?: TaskNode[];
  flatIndex?: number;
}
interface RowTree {
  tasks?: TaskNode[];
  getTaskById?: (id: string) => TaskNode | undefined;
  getVisibleTasks?: () => TaskNode[];
}
interface SliderLike {
  isDragging?: boolean;
  task?: { id: string };
  slider?: Konva.Node;
}
interface Internals {
  context?: {
    store?: { getDataManager?: () => RowTree };
    renderer?: {
      chart?: { bodyGroup?: { rowsCache?: Map<string, { slider?: SliderLike }> } };
    };
  };
}

const treeOf = (instance: unknown) =>
  (instance as Internals | null | undefined)?.context?.store?.getDataManager?.();

/** The bar being moved by its body (not resized: a resize is not a drag of the bar itself). */
function movingBar(instance: unknown): { id: string; node: Konva.Node } | null {
  const rows = (instance as Internals | null | undefined)?.context?.renderer?.chart?.bodyGroup
    ?.rowsCache;
  if (!rows) return null;
  for (const row of rows.values()) {
    const slider = row.slider;
    const node = slider?.slider;
    if (slider?.isDragging && slider.task && node && node.isDragging?.()) {
      return { id: slider.task.id, node };
    }
  }
  return null;
}

const taskOf = (node: TaskNode | undefined) => (node?.data as ChartItem | undefined)?.task;
const isReal = (node: TaskNode | undefined) => !!node && !isFiller(node.data);

interface Drop {
  place: ReorderPlace;
  /** Pixels from the top of the rows (scroll not taken off) and the kind of mark to show. */
  top: number;
  kind: 'line' | 'box';
}

/** The place under a point `y` pixels down the rows (scroll included), or null: nowhere to go. */
function dropAt(instance: unknown, draggedId: string, y: number, rowHeight: number): Drop | null {
  const tree = treeOf(instance);
  const rows = tree?.getVisibleTasks?.();
  const dragged = tree?.getTaskById?.(draggedId);
  if (!tree || !rows || !dragged) return null;
  const levelOf = (parent: TaskNode | undefined) =>
    (parent ? (parent.children ?? []) : (tree.tasks ?? [])).filter(
      (node) => isReal(node) && node.id !== draggedId,
    );
  const inside = (node: TaskNode | undefined) => {
    for (let at = node; at; at = at.parent) if (at.id === draggedId) return true;
    return false;
  };

  const real = rows.filter(isReal);
  const first = real[0];
  const last = real[real.length - 1];
  if (!first || !last) return null;
  const row = rows[Math.floor(y / rowHeight)];
  const rowTop = (node: TaskNode) => (node.flatIndex ?? rows.indexOf(node)) * rowHeight;

  // Above the tasks (the Events row): first at the top. Below them (the empty rows): last.
  if (!isReal(row)) {
    const above = y < rowTop(first);
    const top = levelOf(undefined);
    if (above) return { place: { parentId: null, index: 0 }, top: rowTop(first), kind: 'line' };
    return {
      place: { parentId: null, index: top.length },
      top: rowTop(last) + rowHeight,
      kind: 'line',
    };
  }
  const target = row!;
  // Onto itself or into its own group: nowhere.
  if (inside(target)) return null;
  const within = (y - rowTop(target)) / rowHeight;
  const holds = taskOf(target)?.type !== 'milestone';
  const zone = holds
    ? within < 0.25
      ? 'before'
      : within > 0.75
        ? 'after'
        : 'into'
    : within < 0.5
      ? 'before'
      : 'after';
  if (zone === 'into') {
    return {
      place: { parentId: target.id, index: levelOf(target).length },
      top: rowTop(target),
      kind: 'box',
    };
  }
  const index = levelOf(target.parent).findIndex((node) => node.id === target.id);
  if (index < 0) return null;
  return {
    place: { parentId: target.parent?.id ?? null, index: zone === 'before' ? index : index + 1 },
    top: rowTop(target) + (zone === 'before' ? 0 : rowHeight),
    kind: 'line',
  };
}

/** Whether `place` is where the task is now (nothing to save). */
function isCurrentPlace(instance: unknown, draggedId: string, place: ReorderPlace): boolean {
  const tree = treeOf(instance);
  const dragged = tree?.getTaskById?.(draggedId);
  if (!tree || !dragged) return true;
  const parent = dragged.parent;
  if ((parent?.id ?? null) !== place.parentId) return false;
  const level = (parent ? (parent.children ?? []) : (tree.tasks ?? [])).filter(isReal);
  return level.findIndex((node) => node.id === draggedId) === place.index;
}

export interface BarReorderOptions {
  frame: HTMLElement;
  instanceOf: () => unknown;
  /** The row height now (the toolbar's Half switch changes it). */
  rowHeight: () => number;
  headerHeight: number;
  /** Called when the drag turns into a reorder, before the date drag is stopped. */
  onStart: () => void;
  /** Called on release over a new place. */
  onDrop: (id: string, place: ReorderPlace) => void;
  /** Called when the reorder ends, dropped or not. */
  onEnd: () => void;
}

/** Starts watching bar drags in `frame`; returns the function that stops it. */
export function watchBarReorder(options: BarReorderOptions): () => void {
  const { frame, instanceOf, headerHeight } = options;
  const mark = document.createElement('div');
  mark.className = 'bar-reorder-mark';
  mark.hidden = true;
  frame.appendChild(mark);

  let press: { x: number; y: number } | null = null;
  let active: { id: string; drop: Drop | null } | null = null;
  let lastY = 0;
  let scrollTimer: number | undefined;

  const rowsBox = () => {
    const chart = frame.querySelector<HTMLElement>('.x-gantt-chart');
    if (!chart) return null;
    const box = chart.getBoundingClientRect();
    return { top: box.top + headerHeight, bottom: box.bottom };
  };
  const show = () => {
    const instance = instanceOf();
    const box = rowsBox();
    const drop = active?.drop;
    if (!drop || !box || !instance) {
      mark.hidden = true;
      return;
    }
    const frameTop = frame.getBoundingClientRect().top;
    const top = box.top - frameTop + drop.top - scrollTopOf(instance);
    mark.hidden = false;
    mark.dataset.kind = drop.kind;
    mark.style.top = `${drop.kind === 'line' ? top - 2 : top}px`;
    mark.style.height = drop.kind === 'line' ? '4px' : `${options.rowHeight()}px`;
  };
  const pick = (clientY: number) => {
    const instance = instanceOf();
    const box = rowsBox();
    if (!active || !instance || !box) return;
    const y = Math.max(0, clientY - box.top) + scrollTopOf(instance);
    active.drop = dropAt(instance, active.id, y, options.rowHeight());
    show();
  };
  // Near the top or bottom edge, the rows scroll by themselves while the pointer waits there.
  const autoScroll = () => {
    window.clearInterval(scrollTimer);
    scrollTimer = undefined;
    const box = rowsBox();
    const instance = instanceOf();
    if (!active || !box || !instance) return;
    const edge = options.rowHeight() / 2;
    const step =
      lastY < box.top + edge
        ? -options.rowHeight() / 3
        : lastY > box.bottom - edge
          ? options.rowHeight() / 3
          : 0;
    if (step === 0) return;
    scrollTimer = window.setInterval(() => {
      const current = instanceOf();
      if (!active || !current) return;
      scrollToPosition(current, { x: scrollLeftOf(current), y: scrollTopOf(current) + step });
      pick(lastY);
    }, 30);
  };
  const finish = (drop: boolean) => {
    window.clearInterval(scrollTimer);
    scrollTimer = undefined;
    const done = active;
    active = null;
    press = null;
    mark.hidden = true;
    frame.style.cursor = '';
    if (!done) return;
    const instance = instanceOf();
    if (drop && done.drop && instance && !isCurrentPlace(instance, done.id, done.drop.place)) {
      options.onDrop(done.id, done.drop.place);
    }
    options.onEnd();
  };

  const onDown = (event: MouseEvent) => {
    press = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
  };
  const onMove = (event: MouseEvent) => {
    lastY = event.clientY;
    if (active) {
      pick(event.clientY);
      autoScroll();
      return;
    }
    if (!press || (event.buttons & 1) === 0) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (Math.abs(dy) < options.rowHeight() / 2 || Math.abs(dy) <= Math.abs(dx)) return;
    const instance = instanceOf();
    // Not yet a bar drag: this listener runs before the chart's own, so on a quick move the chart
    // may start its drag only with this very event. Asked again on the next move.
    const bar = instance ? movingBar(instance) : null;
    if (!bar) return;
    // From here on it is a reorder: the date drag ends now (the caller ignores its dates).
    active = { id: bar.id, drop: null };
    options.onStart();
    bar.node.stopDrag();
    frame.style.cursor = 'grabbing';
    pick(event.clientY);
  };
  const onUp = (event: MouseEvent) => {
    if (event.button !== 0) return;
    if (!active) {
      press = null;
      return;
    }
    finish(true);
    // The release is not a click on the bar under it.
    const swallow = (click: MouseEvent) => {
      click.stopPropagation();
      click.preventDefault();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener('click', swallow, true), 0);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && active) finish(false);
  };

  frame.addEventListener('mousedown', onDown, true);
  window.addEventListener('mousemove', onMove, true);
  window.addEventListener('mouseup', onUp, true);
  window.addEventListener('keydown', onKey, true);
  return () => {
    finish(false);
    frame.removeEventListener('mousedown', onDown, true);
    window.removeEventListener('mousemove', onMove, true);
    window.removeEventListener('mouseup', onUp, true);
    window.removeEventListener('keydown', onKey, true);
    mark.remove();
  };
}
