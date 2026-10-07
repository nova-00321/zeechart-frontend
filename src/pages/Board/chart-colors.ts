import { useEffect, useState } from 'react';

// The chart paints on a canvas, which can't use Tailwind classes, so it needs real color values.
// They are read from the design tokens (CSS variables) and re-read when the theme changes.
export interface ChartColors {
  accent: string;
  card: string;
  line: string;
  lineStrong: string;
  danger: string;
  muted: string;
  ink: string;
}

const TOKENS: Record<keyof ChartColors, string> = {
  accent: '--color-accent',
  card: '--color-card',
  line: '--color-line',
  lineStrong: '--color-line-strong',
  danger: '--color-danger',
  muted: '--color-ink-muted',
  ink: '--color-ink',
};

function readColors(): ChartColors {
  const style = getComputedStyle(document.documentElement);
  const read = (token: string) => style.getPropertyValue(token).trim();
  return Object.fromEntries(
    Object.entries(TOKENS).map(([key, token]) => [key, read(token)]),
  ) as unknown as ChartColors;
}

const same = (a: ChartColors, b: ChartColors) =>
  (Object.keys(TOKENS) as (keyof ChartColors)[]).every((key) => a[key] === b[key]);

/** `color` (#rrggbb or rgb(r g b)) with the given opacity, for glows the canvas draws. */
export function withAlpha(color: string, alpha: number): string {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (hex)
    return `rgba(${parseInt(hex[1]!, 16)}, ${parseInt(hex[2]!, 16)}, ${parseInt(hex[3]!, 16)}, ${alpha})`;
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(color);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`;
  return color;
}

/** The token colors for the chart; a new object only when a color actually changed. */
export function useChartColors(): ChartColors {
  const [colors, setColors] = useState(readColors);

  useEffect(() => {
    const refresh = () =>
      setColors((current) => (same(current, readColors()) ? current : readColors()));
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener('change', refresh);
    // An explicit light/dark choice sets data-theme on the root element.
    const attributes = new MutationObserver(refresh);
    attributes.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class'],
    });
    return () => {
      scheme.removeEventListener('change', refresh);
      attributes.disconnect();
    };
  }, []);

  return colors;
}
