import { describe, expect, it } from 'vitest';
import { DEFAULT_ZOOM } from '../../chart-view-slice';
import { dayWidth, pixelsPerDay, scaleFor } from './chart-view';

// The width of a day the chart is drawn with (#65): rounded, so resizing the window changes it
// (and draws the chart anew) only when it really changes.

const WIDTHS = Array.from({ length: 50 }, (_, i) => 400 + i * 40);

describe('dayWidth', () => {
  it('at the default zoom and closer, the same whatever the window width', () => {
    for (const zoom of [DEFAULT_ZOOM, 90, 100]) {
      expect(new Set(WIDTHS.map((width) => dayWidth(zoom, width))).size).toBe(1);
    }
    expect(dayWidth(DEFAULT_ZOOM, 1300)).toBe(30);
  });

  it('zoomed out it follows the width, to 2 significant digits', () => {
    expect(dayWidth(0, 1095)).toBe(3);
    expect(dayWidth(0, 2190)).toBe(6);
    for (const width of WIDTHS) {
      const exact = pixelsPerDay(0, width);
      expect(Math.abs(dayWidth(0, width) - exact) / exact).toBeLessThan(0.05);
    }
  });

  it('a few pixels of resizing mostly leave it as it is', () => {
    const changes = Array.from({ length: 400 }, (_, i) => 1000 + i).filter(
      (width) => dayWidth(0, width) !== dayWidth(0, width + 1),
    ).length;
    // 400 one-pixel steps: the day width (and the chart's options) change a handful of times.
    expect(changes).toBeLessThan(15);
  });
});

describe('scaleFor', () => {
  it('counts in days, weeks or months by the width of a day', () => {
    expect(scaleFor(30).granularity).toBe('day');
    expect(scaleFor(14).granularity).toBe('day');
    expect(scaleFor(13).granularity).toBe('week');
    expect(scaleFor(5).granularity).toBe('week');
    expect(scaleFor(4.9).granularity).toBe('month');
  });

  it('draws cells from that same width', () => {
    expect(scaleFor(30).scaleUnit[1]).toMatchObject({ unit: 'day', cellWidth: 30 });
    expect(scaleFor(8).scaleUnit[1]).toMatchObject({ unit: 'week', cellWidth: 56 });
    expect(scaleFor(3).pixelsPerDay).toBe(3);
  });
});
