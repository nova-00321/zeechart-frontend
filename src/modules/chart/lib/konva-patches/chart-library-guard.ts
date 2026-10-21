import Konva from 'konva';

// chart-konva.ts, chart-dragend.ts, chart-scrollbar-guard.ts, chart-rows.ts and
// chart-bar-reorder.ts all reach into @xpyjs/gantt-react and Konva internals that neither library
// documents or promises to keep: Konva's private `_sceneFunc`/`drawScene` methods, and the chart's
// own id convention for its canvas nodes (see chart-konva.ts and chart-scroll.ts). Both packages
// are pinned to exact versions (package.json) so a routine `npm install` can't silently change
// this shape; this checks it explicitly too, so a *deliberate* version bump that does change it
// fails loudly - at runtime the moment ChartBoard.tsx's module first loads (installChartPatches is
// called at module scope, not inside a component), and in CI via chart-library-guard.spec.ts, which
// calls the same function against the real installed konva package - rather than leaving the
// chart silently misbehaving (wrong hit-testing, a badge drawn in the wrong place, links in the
// wrong color) with nothing to explain why.
//
// This only covers what can be checked with no chart instance mounted: the shape Konva's
// prototypes must have before chart-konva.ts patches them. It does NOT cover the chart's node-id
// convention (link-group-, chart-slider-bar-) the issue also asked for: whether the *library*
// still produces ids with those prefixes can only be checked by mounting @xpyjs/gantt-react and
// inspecting the Konva tree it draws, which needs a much larger test setup (real component
// rendering, not just the Konva module loaded standalone) - tracked separately, not done here.
// The library-internal chains chart-dragend.ts and chart-bar-reorder.ts walk
// (instance.context.renderer.chart.bodyGroup...) have the same problem and are also not covered:
// they are legitimately absent before the chart has drawn its first row, not only when the
// library's internals have moved, so asserting on them needs a mounted instance to tell the two
// apart, and they already fail soft (return false) and are retried on the next render.

/**
 * What `assertChartLibraryShape` needs from Konva: only that each of the three classes has a
 * `prototype` object (true of any class/constructor, which is all a test needs to fake one). Kept
 * this loose so the real `Konva` import satisfies it structurally with no casting at the call site.
 */
export interface KonvaShapeLike {
  Arrow: { prototype: object };
  Line: { prototype: object };
  Layer: { prototype: object };
}

/**
 * Throws if Konva's prototypes no longer have the shape chart-konva.ts patches (see the file
 * comment for what this does not cover). Takes the real `konva` import by default; a caller passes
 * a fake shape to check the "it throws" path without touching the real library's prototypes.
 */
export function assertChartLibraryShape(konva: KonvaShapeLike = Konva): void {
  const need = (
    owner: object,
    name: string,
    target: 'Konva.Arrow.prototype' | 'Konva.Line.prototype' | 'Konva.Layer.prototype',
  ) => {
    // Arrow extends Line, so reading Arrow.prototype._sceneFunc alone would still find a function
    // if Arrow's own override vanished and the lookup fell through to Line's - an own-property
    // descriptor is what actually matches chart-konva.ts's assumption (it captures each shape's
    // own _sceneFunc as the "original" to fall back to for everything that is not a link), and
    // reading it this way works on any object, not only ones TypeScript already knows the shape of.
    const value = Object.getOwnPropertyDescriptor(owner, name)?.value as unknown;
    if (typeof value !== 'function') {
      throw new Error(
        `${target}.${name} is not its own function (got ${
          Object.prototype.hasOwnProperty.call(owner, name) ? typeof value : 'inherited or missing'
        }). @xpyjs/gantt-react / konva no longer have the internal shape the chart depends on ` +
          '(see chart-konva.ts): check their pinned versions in package.json and update the ' +
          'patches in chart-konva.ts, chart-dragend.ts, chart-scrollbar-guard.ts, chart-rows.ts ' +
          'and chart-bar-reorder.ts together.',
      );
    }
  };
  need(konva.Arrow.prototype, '_sceneFunc', 'Konva.Arrow.prototype');
  need(konva.Line.prototype, '_sceneFunc', 'Konva.Line.prototype');
  need(konva.Layer.prototype, 'drawScene', 'Konva.Layer.prototype');
}
