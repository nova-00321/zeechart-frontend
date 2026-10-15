// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStableHandler } from './use-stable-handler';

// The chart library binds its handlers once (#64): what it was given must stay the same function
// and still run what the component means now.
describe('useStableHandler', () => {
  it('is the same function on every render, and runs the latest handler', () => {
    const { result, rerender } = renderHook(
      ({ factor }) => useStableHandler((value: number) => value * factor),
      { initialProps: { factor: 2 } },
    );
    const first = result.current;
    expect(first(5)).toBe(10);

    rerender({ factor: 3 });
    expect(result.current).toBe(first);
    expect(first(5)).toBe(15);
  });
});
