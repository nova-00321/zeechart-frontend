// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { Profiler } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../../../shared/store/app-store';
import LiveCursors from './LiveCursors';
import { liveCursors } from '../lib/live-cursors';

// The others' pointers (#66): a move from the server (about 20 a second per person) must neither
// render the layer again nor start its loop again; the loop reads where they are. And it rests
// when nothing moves, waking for whatever may move a pointer on this screen.

const ann = (x: number, y = 0.2) => ({ id: 'tab-ann', userId: 'u-ann', name: 'Ann', x, y });
const node = () => document.querySelector<HTMLElement>('[data-live-cursor-id="tab-ann"]');

let renders = 0;
const renderLayer = () =>
  render(
    <Profiler id="cursors" onRender={() => void renders++}>
      <LiveCursors />
    </Profiler>,
  );
/** Run `n` animation frames. */
const frames = (n: number) => act(() => vi.advanceTimersByTime(n * 16));

beforeAll(() => {
  // A 1000 × 500 board (jsdom lays nothing out).
  Element.prototype.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      width: 1000,
      height: 500,
      right: 1000,
      bottom: 500,
      x: 0,
      y: 0,
    }) as DOMRect;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
  liveCursors.clear();
  renders = 0;
});

afterEach(() => {
  act(() => liveCursors.clear());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('LiveCursors', () => {
  it('moves from the server: no new render, no new loop, and the pointer follows', () => {
    renderLayer();
    act(() => liveCursors.move(ann(0.1)));
    frames(2);
    expect(node()!.style.transform).toBe('translate(100px, 100px)');
    const cancel = vi.spyOn(window, 'cancelAnimationFrame');
    const rendersBefore = renders;

    for (let i = 1; i <= 20; i++) {
      act(() => liveCursors.move(ann((10 + i) / 100)));
      frames(1);
    }

    expect(renders).toBe(rendersBefore);
    expect(cancel).not.toHaveBeenCalled();
    expect(node()!.style.transform).toBe('translate(300px, 100px)');
  });

  it('someone comes or goes: the layer renders for that', () => {
    renderLayer();
    act(() => liveCursors.move(ann(0.1)));
    expect(node()).not.toBeNull();
    act(() => liveCursors.hide('tab-ann'));
    expect(node()).toBeNull();
  });

  it('rests once nothing moves, and wakes for a move, the store, or input here', () => {
    renderLayer();
    act(() => liveCursors.move(ann(0.1)));
    frames(60);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    frames(60);
    expect(raf).not.toHaveBeenCalled();

    // The zoom changed (the chart moves under the pointer): it places it again, then rests.
    act(() => useAppStore.getState().setZoom(40));
    expect(raf).toHaveBeenCalled();
    frames(60);
    raf.mockClear();
    frames(30);
    expect(raf).not.toHaveBeenCalled();

    // A scroll here, then a move from the server.
    act(() => void window.dispatchEvent(new Event('wheel')));
    expect(raf).toHaveBeenCalledTimes(1);
    frames(60);
    raf.mockClear();
    act(() => liveCursors.move(ann(0.5)));
    expect(raf).toHaveBeenCalledTimes(1);
    frames(1);
    expect(node()!.style.transform).toBe('translate(500px, 100px)');
  });
});
