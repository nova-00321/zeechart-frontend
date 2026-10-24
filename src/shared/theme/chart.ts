// Chart colors for JS charting libraries (SVG/canvas props).
// Values are CSS variables, so they follow light/dark mode like the Tailwind tokens.

/** Categorical series colors, in their fixed assignment order. */
export const CHART_SERIES = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
  'var(--color-chart-6)',
  'var(--color-chart-7)',
  'var(--color-chart-8)',
] as const;

/**
 * Color for the series at `index`. Never cycles: past 8 series, fold the
 * rest into an "Other" series instead of reusing colors.
 */
export function seriesColor(index: number): string {
  const color = CHART_SERIES[index];
  if (!color) {
    throw new RangeError(`Only ${CHART_SERIES.length} series colors; fold extras into "Other".`);
  }
  return color;
}

export const CHART_CHROME = {
  background: 'var(--color-chart-bg)',
  grid: 'var(--color-grid)',
  band: 'var(--color-band)',
  axis: 'var(--color-axis)',
  axisLabel: 'var(--color-axis-label)',
  axisTitle: 'var(--color-axis-title)',
} as const;
