import Konva from 'konva';
import { assertChartLibraryShape } from './chart-library-guard';

// The chart (@xpyjs/gantt) paints on a Konva canvas and has no option for three things the board
// needs: rounded corners on the links, a lag badge on a link, and a task's name on its bar (inside
// when it fits, to the right when it does not). All three are drawn here by hooking Konva itself,
// which is the same module the chart uses. The hooks only touch the chart's own nodes (a link's
// group id starts with "link-group-", a bar's with "chart-slider-bar-") and do nothing else.
//
// What the hooks need to know is kept in the two maps below, filled by ChartBoard.

/** Lag of each link in days, by the link's id. Zero (or missing) draws no badge. */
export const linkLags = new Map<string, number>();

/** What the bar labels use: the names by task id and the colors of the app. */
export const barLabels = {
  names: new Map<string, string>(),
  /** The color of each task, by task id (a milestone's diamond is kept in this color, see below). */
  colors: new Map<string, string>(),
  /**
   * Each group's progress, by task id: the average of its tasks (backend #80). A group is drawn as a
   * bracket, with no fill to show it, so its label says it: "Phase 1 · 50%" (#102).
   */
  groupProgress: new Map<string, number>(),
  ink: '#111827',
  halo: '#ffffff',
  /** The names' font size: smaller when the rows are half height (the toolbar's Half switch). */
  size: 12,
  /** The bar and row heights now, for the milestone diamonds (see below). */
  barHeight: 20,
  rowHeight: 44,
};

/** What a bar's label says: its name, and for a group its progress too. Nothing for no name. */
export function labelOf(taskId: string): string | undefined {
  const name = barLabels.names.get(taskId);
  return name && name + progressSuffix(taskId);
}

/** " · 50%" for a group (see groupProgress), nothing for a task. */
const progressSuffix = (taskId: string) => {
  const progress = barLabels.groupProgress.get(taskId);
  return progress === undefined ? '' : ` · ${progress}%`;
};

/**
 * A label that must fit in `max` (beside a bar): the name is shortened ("…"), never the suffix, so a
 * group's progress always shows. `measure` gives a text's width as the canvas draws it.
 */
export function fitLabel(
  name: string,
  suffix: string,
  max: number,
  measure: (text: string) => number,
): string {
  const full = name + suffix;
  if (!suffix || measure(full) <= max) return full;
  let cut = name;
  while (cut.length > 1 && measure(`${cut}…${suffix}`) > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…${suffix}`;
}

const LINK_PREFIX = 'link-group-';
const BAR_PREFIX = 'chart-slider-bar-';
const LABEL_PREFIX = 'zc-bar-label-';
const CORNER_RADIUS = 8;
/** The thickness of a link line; the chart draws a highlighted (hovered or selected) one thicker. */
export const LINK_WIDTH = 1.5;
const UUID_LENGTH = 36;

type Points = number[];

/** The part of Konva's scene canvas this file uses. */
interface SceneCanvas {
  getContext(): { _context: CanvasRenderingContext2D };
  getPixelRatio(): number;
}

/** Called after each draw of the chart's body (scrolling, zooming, dragging...). */
const drawListeners = new Set<() => void>();

/**
 * Be told whenever the chart has been drawn, which is whenever its scroll position, scale or size
 * may have changed. Used to keep the HTML laid over the chart (the events) in step with it.
 */
export function onChartDraw(listener: () => void): () => void {
  drawListeners.add(listener);
  return () => void drawListeners.delete(listener);
}

/** Badges waiting to be drawn after the whole layer, so that no bar or line ends up over one. */
interface PendingBadge {
  points: Points;
  lag: number;
  color: string;
  highlight: boolean;
  /** The chart's group for the link: hovering the badge acts on it as hovering the line would. */
  group: Konva.Group | null;
}
const pendingBadges: PendingBadge[] = [];

/** Where each badge was drawn last (stage pixels), to find the one under the pointer. */
let drawnBadges: { group: Konva.Group; x: number; y: number; width: number; height: number }[] = [];
/** The link whose badge the pointer is over. */
let hoveredLink: Konva.Group | null = null;

/**
 * Konva's own functions, kept on the window the first time this file loads. Under hot reload this
 * file runs again; wrapping the already wrapped functions would leave the old behaviour running
 * under the new one, so every install wraps these originals instead.
 */
interface KonvaOriginals {
  arrowSceneFunc: (this: Konva.Arrow, ctx: Konva.Context) => void;
  lineSceneFunc: (this: Konva.Line, ctx: Konva.Context) => void;
  layerDrawScene: (this: Konva.Layer, ...args: unknown[]) => unknown;
}
const originals = (): KonvaOriginals => {
  const store = globalThis as unknown as { __zeeChartKonva?: KonvaOriginals };
  return (store.__zeeChartKonva ??= {
    arrowSceneFunc: (
      Konva.Arrow.prototype as unknown as KonvaOriginals & {
        _sceneFunc: KonvaOriginals['arrowSceneFunc'];
      }
    )._sceneFunc,
    lineSceneFunc: (
      Konva.Line.prototype as unknown as { _sceneFunc: KonvaOriginals['lineSceneFunc'] }
    )._sceneFunc,
    layerDrawScene: (
      Konva.Layer.prototype as unknown as { drawScene: KonvaOriginals['layerDrawScene'] }
    ).drawScene,
  });
};

/** The id of the link a Konva arrow draws: the chart names its group "link-group-<id>-<from>-<to>-<type>". */
const linkIdOf = (arrow: Konva.Arrow) =>
  (arrow.getParent()?.id() ?? '').slice(LINK_PREFIX.length, LINK_PREFIX.length + UUID_LENGTH);

const isLinkArrow = (arrow: Konva.Arrow) => (arrow.getParent()?.id() ?? '').startsWith(LINK_PREFIX);

/** A polyline whose corners are rounded, each by at most half of the two segments it joins. */
function roundedPath(ctx: CanvasRenderingContext2D, points: Points) {
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length - 2; i += 2) {
    const [px, py] = [points[i - 2]!, points[i - 1]!];
    const [cx, cy] = [points[i]!, points[i + 1]!];
    const [nx, ny] = [points[i + 2]!, points[i + 3]!];
    const radius = Math.min(
      CORNER_RADIUS,
      Math.hypot(cx - px, cy - py) / 2,
      Math.hypot(nx - cx, ny - cy) / 2,
    );
    ctx.arcTo(cx, cy, nx, ny, radius);
  }
  ctx.lineTo(points[points.length - 2]!, points[points.length - 1]!);
}

/** The point `distance` along the line from its start (the predecessor), kept before its end. */
function pointAlong(points: Points, distance: number): { x: number; y: number } {
  let total = 0;
  for (let i = 0; i < points.length - 2; i += 2) {
    total += Math.hypot(points[i + 2]! - points[i]!, points[i + 3]! - points[i + 1]!);
  }
  let left = Math.max(0, Math.min(distance, total - 14));
  for (let i = 0; i < points.length - 2; i += 2) {
    const [x1, y1, x2, y2] = [points[i]!, points[i + 1]!, points[i + 2]!, points[i + 3]!];
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (left <= length || i === points.length - 4) {
      const t = length === 0 ? 0 : Math.min(1, left / length);
      return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t };
    }
    left -= length;
  }
  return { x: points[0]!, y: points[1]! };
}

/**
 * The lag pill, on the line right next to its predecessor, so it is clear whose lag it is. Links
 * that leave the same point (slot 0, 1, 2...) are set one after the other along their lines.
 */
function drawBadge(
  ctx: CanvasRenderingContext2D,
  badge: PendingBadge,
  slot: number,
): { x: number; y: number; width: number; height: number } {
  const text = `${badge.lag > 0 ? '+' : '−'}${Math.abs(badge.lag)}d`;
  ctx.save();
  ctx.font = '600 11px system-ui, sans-serif';
  const width = ctx.measureText(text).width + 12;
  const height = 17;
  const spot = pointAlong(badge.points, 10 + width / 2 + slot * (width + 6));
  ctx.beginPath();
  ctx.roundRect(spot.x - width / 2, spot.y - height / 2, width, height, height / 2);
  // A badge goes with its line: when the line is highlighted the pill is filled with the line's
  // color, so it is clear which lag belongs to the line that is thick.
  ctx.fillStyle = badge.highlight ? badge.color : '#ffffff';
  ctx.fill();
  ctx.lineWidth = badge.highlight ? 2 : 1;
  ctx.strokeStyle = badge.color;
  ctx.setLineDash([]);
  ctx.stroke();
  ctx.fillStyle = badge.highlight ? '#ffffff' : badge.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, spot.x, spot.y + 0.5);
  ctx.restore();
  return { x: spot.x - width / 2, y: spot.y - height / 2, width, height };
}

/**
 * The whole route of a link. The chart draws a link as two nodes in one group: a Line for the long
 * part and an Arrow for the last segment (with the head). Both are joined here into one list of
 * points, in the group's own coordinates.
 */
function routeOf(arrow: Konva.Arrow): Points {
  const line = arrow.getParent()?.findOne('Line') as Konva.Line | undefined;
  const raw = [...(line?.points() ?? []), ...arrow.points()];
  const route: Points = [];
  for (let i = 0; i < raw.length; i += 2) {
    const [x, y] = [raw[i]!, raw[i + 1]!];
    // The two parts meet at a point, and the line may end with the same point twice.
    if (route.length >= 2 && route[route.length - 2] === x && route[route.length - 1] === y)
      continue;
    route.push(x, y);
  }
  return route;
}

const isLinkLine = (line: Konva.Line) =>
  line.className === 'Line' && (line.getParent()?.id() ?? '').startsWith(LINK_PREFIX);

/**
 * A link stays where its tasks are. The chart makes both parts of every link draggable (for moving
 * a link's ends, which the board turns off: `links.move`) and pins a dragged part to the stage's
 * absolute origin, so dragging a line moved it right by however far the chart was scrolled and left
 * it apart from its bars. Done at the first draw, before anyone can press the line; a click still
 * selects it (and opens its control), as before.
 */
const keepInPlace = (shape: Konva.Shape) => {
  if (shape.draggable()) shape.draggable(false);
};

function patchLinks() {
  const { arrowSceneFunc, lineSceneFunc } = originals();

  // The Line part of a link is drawn by the Arrow below (as one rounded route), so it draws nothing
  // on screen. It still draws on the hit canvas, so a click anywhere on the line is found.
  (Konva.Line.prototype as unknown as { _sceneFunc: typeof lineSceneFunc })._sceneFunc = function (
    this: Konva.Line,
    ctx: Konva.Context,
  ) {
    if (isLinkLine(this)) {
      keepInPlace(this);
      if (!(ctx.canvas as { hitCanvas?: boolean }).hitCanvas) return;
    }
    return lineSceneFunc.call(this, ctx);
  };

  (Konva.Arrow.prototype as unknown as { _sceneFunc: typeof arrowSceneFunc })._sceneFunc =
    function (this: Konva.Arrow, ctx: Konva.Context) {
      const points = this.points();
      if (isLinkArrow(this)) keepInPlace(this);
      if (!isLinkArrow(this) || points.length < 4) return arrowSceneFunc.call(this, ctx);
      const route = routeOf(this);

      // The whole route with rounded corners. (On the hit canvas too, so a click lands on the curve.)
      roundedPath(ctx._context, route);
      ctx.strokeShape(this);

      // The arrow head: let Konva draw it on a short piece of the last segment, just the length of
      // the head. (Drawing the whole segment again would cover the rounded corner before it with
      // a square one.)
      const attrs = this.attrs as { points: Points };
      const [fromX, fromY, toX, toY] = points.slice(-4) as [number, number, number, number];
      const run = Math.hypot(toX - fromX, toY - fromY);
      const keep = Math.min(run, this.pointerLength() + 2);
      const scale = run === 0 ? 0 : keep / run;
      attrs.points = [toX - (toX - fromX) * scale, toY - (toY - fromY) * scale, toX, toY];
      try {
        arrowSceneFunc.call(this, ctx);
      } finally {
        attrs.points = points;
      }

      const lag = linkLags.get(linkIdOf(this));
      if (lag && !(ctx.canvas as { hitCanvas?: boolean }).hitCanvas) {
        const stroke = this.stroke();
        // Kept in screen coordinates: it is drawn later, outside this arrow's transforms.
        const transform = this.getAbsoluteTransform();
        const absolute: Points = [];
        for (let i = 0; i < route.length; i += 2) {
          const point = transform.point({ x: route[i]!, y: route[i + 1]! });
          absolute.push(point.x, point.y);
        }
        pendingBadges.push({
          group: this.getParent() as Konva.Group | null,
          points: absolute,
          lag,
          color: typeof stroke === 'string' ? stroke : '#64748b',
          highlight: this.strokeWidth() > LINK_WIDTH + 0.5,
        });
      }
    };
}

/** White on a dark bar, dark on a light one. */
function textColorFor(fill: unknown): string {
  const hex =
    typeof fill === 'string' ? /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(fill) : null;
  if (!hex) return barLabels.ink;
  const [r, g, b] = [hex[1]!, hex[2]!, hex[3]!].map((part) => parseInt(part, 16));
  return 0.299 * r! + 0.587 * g! + 0.114 * b! < 150 ? '#ffffff' : '#111827';
}

/** A name beside its bar is cut to this width (with "…"), so it does not run across the chart. */
const OUTSIDE_LABEL_MAX = 240;

/** Room kept between a name inside its bar and each end of the bar. */
const INSIDE_PADDING = 10;

/**
 * The narrowest task bar that holds a shortened name ("Design re…") inside it (#104): with the
 * padding, about five characters show. A narrower bar puts its name beside it.
 */
export const INSIDE_MIN_BAR = 60;

/**
 * Where a bar's name goes:
 * - `inside`: the whole name fits on the bar, centred;
 * - `inside-cut`: a task's name too long for its bar, shortened with "…" on it (a wide enough bar);
 * - `under`: a group's name, centred under its bracket (full-height rows only);
 * - `beside`: to the right of the bar (no room, or a group on a half-height row).
 * Groups never use `inside-cut`: their label also carries the progress, which must stay whole.
 */
export function labelPlace(
  barWidth: number,
  textWidth: number,
  isGroup: boolean,
  underBracket: boolean,
): 'inside' | 'inside-cut' | 'under' | 'beside' {
  const fits = textWidth + 2 * INSIDE_PADDING <= barWidth;
  if (isGroup) return fits && underBracket ? 'under' : 'beside';
  if (fits) return 'inside';
  return barWidth >= INSIDE_MIN_BAR ? 'inside-cut' : 'beside';
}

/**
 * Put each bar's name on it (see labelPlace): inside when it fits, shortened inside a wide task
 * bar, otherwise to the right of the bar.
 * Runs before a layer is drawn, so every redraw (a drag, a resize, a new zoom) has labels that
 * match the bars. A label is a child of the bar's group, so it moves with the bar.
 */
function syncLabels(layer: Konva.Layer) {
  const bars = layer.find((node: Konva.Node) => node.id().startsWith(BAR_PREFIX));
  for (const group of bars) {
    const taskId = group.id().slice(BAR_PREFIX.length);
    const slider = (group as Konva.Group).getChildren()[0] as Konva.Group | undefined;
    const labelId = `${LABEL_PREFIX}${taskId}`;
    const existing = slider?.findOne(`#${labelId}`) as Konva.Text | undefined;
    const name = labelOf(taskId);
    const body = slider?.getChildren()[0];
    // A milestone's diamond gets its fill when the chart first draws it and never again, so a new
    // color of the task would not show. Put the task's color on it at every draw.
    if (body?.className === 'RegularPolygon') {
      const color = barLabels.colors.get(taskId);
      if (color && body.getAttr('fill') !== color) body.setAttr('fill', color);
      // Its size and middle are also set only then (from the bar and row height), so after the
      // Half switch it would keep the old size and overflow its row. Kept as the chart sets them.
      const radius = Math.min(barLabels.barHeight, barLabels.rowHeight / 2);
      if (body.getAttr('radius') !== radius) body.setAttr('radius', radius);
      if (body.y() !== barLabels.barHeight / 2) body.y(barLabels.barHeight / 2);
    }
    // No name (an empty row), or a milestone (the chart labels those itself): no label.
    if (!slider || !name || !body || body.className === 'RegularPolygon') {
      existing?.destroy();
      continue;
    }

    const label =
      existing ??
      new Konva.Text({
        id: labelId,
        listening: false,
        fontStyle: '600',
        wrap: 'none',
        // A long name stops at its width with "…" (see OUTSIDE_LABEL_MAX).
        ellipsis: true,
        verticalAlign: 'middle',
      });
    if (!existing) slider.add(label);
    label.text(name);
    label.fontSize(barLabels.size);
    label.fontFamily(getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif');
    const textWidth = Math.ceil(label.measureSize(name).width) + 1;
    const barWidth = slider.width();
    const isGroup = body.className !== 'Rect';
    // Under a group's bracket only on full-height rows; on half-height rows there is no room
    // under it (the name would run into the next row), so it goes to the right like a long name.
    const underBracket = isGroup && barLabels.size >= 12;
    const place = labelPlace(barWidth, textWidth, isGroup, underBracket);
    if (place === 'under') {
      // A group's bracket is a thin line: the name is centred under it.
      label.setAttrs({
        x: (barWidth - textWidth) / 2,
        width: textWidth,
        y: 10,
        height: 14,
        fill: barLabels.ink,
        stroke: undefined,
        strokeWidth: 0,
      });
    } else if (place === 'inside') {
      label.setAttrs({
        x: (barWidth - textWidth) / 2,
        width: textWidth,
        y: 0,
        height: slider.height(),
        fill: textColorFor(body.getAttr('fill')),
        stroke: undefined,
        strokeWidth: 0,
      });
    } else if (place === 'inside-cut') {
      // A long name on a wide bar (#104): on the bar, cut with "…" by the label's own ellipsis at
      // the bar's width, instead of beside it.
      label.setAttrs({
        x: INSIDE_PADDING,
        width: barWidth - 2 * INSIDE_PADDING,
        y: 0,
        height: slider.height(),
        fill: textColorFor(body.getAttr('fill')),
        stroke: undefined,
        strokeWidth: 0,
      });
    } else {
      // Not enough room on the bar: to its right, with a halo so lines under it stay readable. A
      // long name is shortened there, but a group's progress after it stays whole (#102).
      const shown = fitLabel(
        barLabels.names.get(taskId) ?? name,
        progressSuffix(taskId),
        OUTSIDE_LABEL_MAX,
        (text) => Math.ceil(label.measureSize(text).width) + 1,
      );
      if (shown !== name) label.text(shown);
      label.setAttrs({
        x: barWidth + 8,
        width: Math.min(Math.ceil(label.measureSize(shown).width) + 1, OUTSIDE_LABEL_MAX),
        y: 0,
        height: slider.height(),
        fill: barLabels.ink,
        stroke: barLabels.halo,
        strokeWidth: 3,
        fillAfterStrokeEnabled: true,
      });
    }
    label.moveToTop();
  }
}

/** Draw the lag badges over everything the layer has drawn (bars, labels, other lines). */
function flushBadges(layer: Konva.Layer, can: SceneCanvas | undefined) {
  drawnBadges = [];
  if (pendingBadges.length === 0) return;
  const canvas = can ?? layer.getCanvas();
  const context = canvas.getContext()._context;
  const ratio = canvas.getPixelRatio();
  context.save();
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  // Links leaving the same point share a slot counter, so their badges do not sit on each other.
  const taken = new Map<string, number>();
  for (const badge of pendingBadges) {
    const key = `${Math.round(badge.points[0]!)},${Math.round(badge.points[1]!)}`;
    const slot = taken.get(key) ?? 0;
    taken.set(key, slot + 1);
    const box = drawBadge(context, badge, slot);
    if (badge.group) drawnBadges.push({ group: badge.group, ...box });
  }
  context.restore();
}

const bodyLayers = new WeakMap<Konva.Layer, boolean>();

function patchLabels() {
  const proto = Konva.Layer.prototype as unknown as {
    drawScene: (this: Konva.Layer, ...args: unknown[]) => unknown;
  };
  const original = originals().layerDrawScene;
  proto.drawScene = function (this: Konva.Layer, ...args: unknown[]) {
    // Only the chart's body layer has bars; it is the one with the links group.
    let isBody = bodyLayers.get(this);
    if (isBody === undefined) {
      isBody = !!this.findOne('.links-group');
      bodyLayers.set(this, isBody);
    }
    if (!isBody) return original.apply(this, args);
    pendingBadges.length = 0;
    syncLabels(this);
    const result = original.apply(this, args);
    flushBadges(this, args[0] as SceneCanvas | undefined);
    drawListeners.forEach((listener) => listener());
    return result;
  };
}

/** The link group of the badge drawn under this pointer position (the last drawn is on top). */
function badgeAt(point: { clientX: number; clientY: number }): Konva.Group | null {
  for (let i = drawnBadges.length - 1; i >= 0; i--) {
    const badge = drawnBadges[i]!;
    const box = badge.group.getStage()?.container().getBoundingClientRect();
    if (!box) continue;
    const x = point.clientX - box.left;
    const y = point.clientY - box.top;
    if (x >= badge.x && x <= badge.x + badge.width && y >= badge.y && y <= badge.y + badge.height) {
      return badge.group;
    }
  }
  return null;
}

/** Whether the pointer is over a lag badge. */
export const isOverBadge = (point: { clientX: number; clientY: number }) => badgeAt(point) !== null;

/**
 * Hovering a lag badge highlights its link, the same way hovering the line does. The badges are
 * drawn on the canvas, not nodes of their own, so the pointer is matched against where they were
 * drawn and the chart's own hover handlers of the link are triggered for it.
 *
 * A badge has priority over whatever is under it. Returns true while the pointer is over one; the
 * caller then keeps the event from the chart, so a line that runs under the badge is not hovered
 * (and, when the pointer first reaches the badge, the chart is told the pointer left that line).
 */
export function updateBadgeHover(event: {
  clientX: number;
  clientY: number;
  buttons: number;
}): boolean {
  // While a button is down a bar is being dragged or a link made: no badge hover then.
  const over = event.buttons === 0 ? badgeAt(event) : null;
  if (over !== hoveredLink) {
    const left = hoveredLink;
    hoveredLink = over;
    if (over) {
      // The line under the badge may be hovered already: tell the chart the pointer left it.
      over.getStage()?.content.dispatchEvent(new MouseEvent('mouseleave'));
    }
    left?.fire('mouseout', { target: left });
    over?.fire('mouseover', { target: over });
  }
  return over !== null;
}

/** Let go of a hovered badge (the pointer left the chart). */
export function clearBadgeHover() {
  updateBadgeHover({ clientX: -1, clientY: -1, buttons: 1 });
}

/**
 * A click or right-click on a badge is a click on its link: select it, or open its menu, as
 * clicking the line would. Returns false when the pointer is not on a badge.
 */
export function actOnBadge(event: MouseEvent, type: 'click' | 'contextmenu'): boolean {
  const group = badgeAt(event);
  if (!group) return false;
  group.fire(type, { target: group, evt: event }, true);
  return true;
}

/** Hook Konva. Safe to call again, and under hot reload: it wraps the saved originals each time. */
export function installChartPatches() {
  assertChartLibraryShape();
  patchLinks();
  patchLabels();
}

/** Forget the selected links, so their lines go back to the normal thickness. */
export function clearLinkSelection(instance: unknown): void {
  const chart = (
    instance as {
      context?: { renderer?: { chart?: { linkGroup?: { selectedMap?: Map<unknown, unknown> } } } };
    } | null
  )?.context?.renderer?.chart;
  const selected = chart?.linkGroup?.selectedMap;
  if (!selected || selected.size === 0) return;
  selected.clear();
  (instance as { render: () => void }).render();
}

/**
 * The task whose bar is at a point of the screen in `container` (the chart's frame), or null. For
 * touch: the chart itself only answers mouse clicks, and a tap reaches it as none.
 */
export function taskAtPoint(container: Element, clientX: number, clientY: number): string | null {
  const stage = Konva.stages.find((candidate) => container.contains(candidate.container()));
  if (!stage) return null;
  const box = stage.container().getBoundingClientRect();
  let node: Konva.Node | null =
    stage.getIntersection({ x: clientX - box.left, y: clientY - box.top }) ?? null;
  for (; node; node = node.getParent()) {
    const id = node.id();
    if (id.startsWith(BAR_PREFIX)) return id.slice(BAR_PREFIX.length);
  }
  return null;
}
