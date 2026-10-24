// A bug in the chart (0.1.3) that throws "Cannot read properties of null (reading 'style')".
//
// The scrollbar fades in with `requestAnimationFrame` and `setTimeout` callbacks it does not keep
// track of, and its `destroy()` sets its elements to null. When the chart is rebuilt while such a
// callback is pending (a row dropped into a group, a group made: the tree changes and the chart is
// built again), the callback runs on the destroyed scrollbar and throws. Nothing breaks on screen,
// but it is an uncaught error every time.
//
// After `destroy()`, this leaves harmless stand-ins in place of the two elements and marks the
// scrollbar hidden, so a late callback writes to an object nobody shows, or does nothing.

interface ScrollbarLike {
  destroy?: (...args: unknown[]) => unknown;
  hScrollbar?: unknown;
  vScrollbar?: unknown;
  isVisible?: boolean;
}
interface Internals {
  context?: { getScrollbar?: () => ScrollbarLike | undefined };
}

// The original is kept on the prototype, so a code reload while developing does not stack wrappers.
const ORIGINAL = '__zeeChartScrollbarDestroy';

/** Make the scrollbar's destroy safe for its own late callbacks. Safe to call again and again. */
export function guardScrollbarAfterDestroy(instance: unknown): boolean {
  const scrollbar = (instance as Internals | null | undefined)?.context?.getScrollbar?.();
  const proto = scrollbar
    ? (Object.getPrototypeOf(scrollbar) as Record<string, unknown> | null)
    : null;
  if (!proto || typeof proto.destroy !== 'function') return false;
  const original = (proto[ORIGINAL] ?? proto.destroy) as NonNullable<ScrollbarLike['destroy']>;
  proto[ORIGINAL] = original;
  proto.destroy = function (this: ScrollbarLike, ...args: unknown[]) {
    const result = original.apply(this, args);
    this.hScrollbar = { style: {} };
    this.vScrollbar = { style: {} };
    this.isVisible = false;
    return result;
  };
  return true;
}
