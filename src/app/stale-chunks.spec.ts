// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadOnStaleChunks } from './stale-chunks';

// A chunk that no longer exists after a new release (#63): the page reloads once onto the new
// release, and not again and again if it is missing for another reason.

const reload = vi.fn();
const failToLoad = () => window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));

beforeAll(() => {
  Object.defineProperty(window, 'location', {
    value: { ...window.location, reload },
    writable: true,
  });
  reloadOnStaleChunks();
});

beforeEach(() => {
  reload.mockClear();
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-15T10:00:00Z'));
});

afterEach(() => vi.useRealTimers());

describe('reloadOnStaleChunks', () => {
  it('a chunk fails to load: the page reloads, onto the new release', () => {
    failToLoad();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('failing again just after that reload: no second reload (the page says it could not load)', () => {
    failToLoad();
    // The page reloaded: the same tab, its storage kept.
    vi.setSystemTime(new Date('2026-10-15T10:00:03Z'));
    failToLoad();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('much later (another release): it reloads again', () => {
    failToLoad();
    vi.setSystemTime(new Date('2026-10-15T11:00:00Z'));
    failToLoad();
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
