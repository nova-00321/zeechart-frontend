// The real browser build of Konva, with the few globals it reads at module scope (see
// chart-library-guard.spec.ts): nothing is drawn on a real canvas, the shapes' draw functions are
// called with a context that does nothing.
globalThis.addEventListener ??= () => undefined;
globalThis.removeEventListener ??= () => undefined;
(globalThis as { window?: unknown }).window ??= globalThis;
(globalThis as { document?: unknown }).document ??= {
  createElement: () => ({
    getContext: () => null,
    style: {},
    addEventListener() {},
    removeEventListener() {},
  }),
  documentElement: { style: {} },
  addEventListener() {},
  removeEventListener() {},
};
(globalThis as { navigator?: unknown }).navigator ??= { userAgent: 'node' };

import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import Konva from 'konva';
import { barLabels, fitLabel, installChartPatches, labelOf } from './chart-konva';

/** A drawing context that accepts every call and draws nothing. */
const context = (): Konva.Context => {
  const nothing: unknown = new Proxy(() => undefined, {
    get: (_target, key) => (key === 'canvas' ? {} : nothing),
  });
  return nothing as Konva.Context;
};
const draw = (shape: Konva.Shape) =>
  (shape as unknown as { _sceneFunc: (ctx: Konva.Context) => void })._sceneFunc(context());

beforeAll(() => installChartPatches());

describe("the chart's links", () => {
  // The chart makes a link's parts draggable and pins a dragged one to the stage's origin: a link
  // dragged on a scrolled chart moved off its tasks.
  it('stay where their tasks are: once drawn, neither part of a link can be dragged', () => {
    const group = new Konva.Group({ id: 'link-group-0b1f1d6e-3c1a-4e0a-9d8b-5a5f6f7c8d90-a-b-FS' });
    const line = new Konva.Line({ points: [0, 0, 40, 0, 40, 20], draggable: true });
    const arrow = new Konva.Arrow({ points: [40, 20, 80, 20], draggable: true });
    group.add(line, arrow);

    draw(line);
    draw(arrow);

    expect([line.draggable(), arrow.draggable()]).toEqual([false, false]);
  });

  it('leave every other line alone', () => {
    const group = new Konva.Group({ id: 'chart-slider-bar-x' });
    const line = new Konva.Line({ points: [0, 0, 10, 0], draggable: true });
    group.add(line);
    draw(line);
    expect(line.draggable()).toBe(true);
  });
});

describe("a bar's label (#102)", () => {
  // The maps are the module's own (shared by every test here): left as they were found.
  afterEach(() => {
    barLabels.names.clear();
    barLabels.groupProgress.clear();
  });

  it("a group's says its progress too (its bracket has no fill to show it)", () => {
    barLabels.names.set('g', 'Phase 1');
    barLabels.groupProgress.set('g', 50);
    expect(labelOf('g')).toBe('Phase 1 · 50%');
    barLabels.groupProgress.set('g', 0);
    expect(labelOf('g')).toBe('Phase 1 · 0%');
  });

  it("a task's is its name alone (its bar shows its progress), and no name is no label", () => {
    barLabels.names.set('t', 'Design');
    expect(labelOf('t')).toBe('Design');
    expect(labelOf('nothing')).toBeUndefined();
  });
});

describe('a label beside its bar (#102)', () => {
  // 10 px a character, as if drawn.
  const measure = (text: string) => text.length * 10;

  it("keeps a long group name's progress whole: the name is shortened instead", () => {
    const shown = fitLabel('Discovery, research and interviews', ' · 50%', 200, measure);
    expect(shown.endsWith('… · 50%')).toBe(true);
    expect(measure(shown)).toBeLessThanOrEqual(200);
  });

  it('leaves a label that fits as it is, and a task (no suffix) to the canvas\'s own "…"', () => {
    expect(fitLabel('Phase 1', ' · 50%', 200, measure)).toBe('Phase 1 · 50%');
    expect(fitLabel('A very long task name that will not fit', '', 100, measure)).toBe(
      'A very long task name that will not fit',
    );
  });
});
