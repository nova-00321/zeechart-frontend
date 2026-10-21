// Loads the real browser build of Konva (not the Node build, which needs the native `canvas`
// package we don't install) with the handful of globals it reads at module scope. Nothing here
// draws anything - it only needs the class definitions to exist, not a working canvas.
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

import { describe, expect, it } from 'vitest';
import Konva from 'konva';
import { assertChartLibraryShape, type KonvaShapeLike } from './chart-library-guard';

// This is exactly what the issue (#77) asked for: a test that fails CI the moment a dependency
// bump changes the private Konva shape chart-konva.ts patches, instead of only breaking silently
// the next time someone opens a project board. It does NOT cover the chart's own node-id
// convention (link-group-, chart-slider-bar-) - see chart-library-guard.ts's file comment for why.

describe('assertChartLibraryShape', () => {
  it('does not throw against the real, installed konva package', () => {
    // Proves the shim above actually loaded the real library, not an empty stub.
    expect(typeof Konva.Arrow.prototype._sceneFunc).toBe('function');
    expect(() => assertChartLibraryShape()).not.toThrow();
  });

  it('throws, naming the member, when a patched prototype method goes missing', () => {
    const broken: KonvaShapeLike = {
      Arrow: { prototype: {} }, // _sceneFunc gone, as a future konva release could do
      Line: { prototype: { _sceneFunc: () => undefined } },
      Layer: { prototype: { drawScene: () => undefined } },
    };
    expect(() => assertChartLibraryShape(broken)).toThrow(
      /Konva.Arrow.prototype._sceneFunc is not its own function/,
    );
  });

  it('checks Line._sceneFunc and Layer.drawScene too, not only Arrow', () => {
    const okArrow = { prototype: { _sceneFunc: () => undefined } };
    expect(() =>
      assertChartLibraryShape({
        Arrow: okArrow,
        Line: { prototype: {} },
        Layer: { prototype: { drawScene: () => undefined } },
      }),
    ).toThrow(/Konva.Line.prototype._sceneFunc is not its own function/);
    expect(() =>
      assertChartLibraryShape({
        Arrow: okArrow,
        Line: { prototype: { _sceneFunc: () => undefined } },
        Layer: { prototype: {} },
      }),
    ).toThrow(/Konva.Layer.prototype.drawScene is not its own function/);
  });

  it('is not fooled by Arrow inheriting Line._sceneFunc (real Konva: Arrow extends Line)', () => {
    // A plain `typeof proto._sceneFunc === 'function'` check would miss this: if Arrow's own
    // override ever disappeared, reading Arrow.prototype._sceneFunc would still find Line's
    // *inherited* one via the real class chain (Arrow extends Line) and look fine - while
    // chart-konva.ts's patch, which specifically captures each shape's own method as "the
    // original" to fall back to, would silently start wrapping the wrong one. Confirmed against
    // this exact failure mode: temporarily renaming Arrow's real _sceneFunc in the installed
    // node_modules/konva on disk and rerunning `npm test` without this own-property check left
    // every test passing; with it, the renamed case is caught, which is what this locks in.
    class LineLike {
      _sceneFunc() {
        return undefined;
      }
    }
    class ArrowWithNoOwnOverride extends LineLike {}
    // Confirms the setup actually models the bug: Arrow's prototype has no own _sceneFunc here,
    // only an inherited one (exactly like the real Konva.Arrow after a renamed/removed override).
    expect(
      Object.prototype.hasOwnProperty.call(ArrowWithNoOwnOverride.prototype, '_sceneFunc'),
    ).toBe(false);
    expect(typeof ArrowWithNoOwnOverride.prototype._sceneFunc).toBe('function');

    expect(() =>
      assertChartLibraryShape({
        Arrow: ArrowWithNoOwnOverride,
        Line: LineLike,
        Layer: { prototype: { drawScene: () => undefined } },
      }),
    ).toThrow(/Konva.Arrow.prototype._sceneFunc is not its own function/);
  });
});
