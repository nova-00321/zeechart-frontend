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

import { beforeAll, describe, expect, it } from 'vitest';
import Konva from 'konva';
import { installChartPatches } from './chart-konva';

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
