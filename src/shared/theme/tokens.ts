// Registry of color tokens, for the style guide page (/style-guide).
// Keep in sync with src/shared/theme/theme.css: the page flags any token whose CSS
// variable resolves empty as "missing".

export interface ColorToken {
  /** Tailwind color name: used as `bg-<name>`, `text-<name>`, `border-<name>`... */
  name: string;
  /** CSS variable holding the value (mode-dependent tokens use --zc-*). */
  cssVar: string;
  /** What it's for. */
  purpose: string;
}

export interface ColorTokenGroup {
  title: string;
  /** Utility prefixes worth showing for this group, e.g. ['bg'] or ['text']. */
  utilities: string[];
  /** Same value in light and dark mode. */
  modeInvariant?: boolean;
  note?: string;
  tokens: ColorToken[];
}

export const COLOR_TOKEN_GROUPS: ColorTokenGroup[] = [
  {
    title: 'Surfaces',
    utilities: ['bg'],
    tokens: [
      { name: 'page', cssVar: '--zc-page', purpose: 'Page background' },
      { name: 'card', cssVar: '--zc-card', purpose: 'Cards, panels, dialogs' },
      { name: 'elevated', cssVar: '--zc-elevated', purpose: 'Menus, dropdowns, popovers' },
      { name: 'field', cssVar: '--zc-field', purpose: 'Inputs, secondary buttons, tracks' },
      { name: 'hover', cssVar: '--zc-hover', purpose: 'Hover wash (accent-tinted)' },
      { name: 'overlay', cssVar: '--zc-overlay', purpose: 'Modal backdrop' },
    ],
  },
  {
    title: 'Text',
    utilities: ['text'],
    tokens: [
      { name: 'ink', cssVar: '--zc-ink', purpose: 'Headings, titles, values' },
      { name: 'ink-body', cssVar: '--zc-ink-body', purpose: 'Default body text' },
      { name: 'ink-muted', cssVar: '--zc-ink-muted', purpose: 'Labels, secondary text' },
      { name: 'ink-faint', cssVar: '--zc-ink-faint', purpose: 'Decorative only (low contrast)' },
    ],
  },
  {
    title: 'Borders',
    utilities: ['border'],
    tokens: [
      { name: 'line', cssVar: '--zc-line', purpose: 'Cards, dividers' },
      { name: 'line-strong', cssVar: '--zc-line-strong', purpose: 'Inputs, secondary buttons' },
      { name: 'focus', cssVar: '--zc-accent', purpose: 'Focus outline / ring' },
    ],
  },
  {
    title: 'Accent',
    utilities: ['bg', 'text', 'border'],
    tokens: [
      { name: 'accent', cssVar: '--zc-accent', purpose: 'Brand, primary actions' },
      { name: 'accent-strong', cssVar: '--zc-accent-strong', purpose: 'Hover, accent text, links' },
      { name: 'accent-soft', cssVar: '--zc-accent-soft', purpose: 'Tinted backgrounds' },
      { name: 'on-accent', cssVar: '--zc-on-accent', purpose: 'Text on accent fills' },
    ],
  },
  {
    title: 'Feedback',
    utilities: ['text', 'bg', 'border'],
    note: '<name> = text/icon, -soft = background, -line = border. Always pair with an icon + label.',
    tokens: [
      { name: 'success', cssVar: '--zc-success', purpose: 'Success text / icon' },
      { name: 'success-soft', cssVar: '--zc-success-soft', purpose: 'Success background' },
      { name: 'success-line', cssVar: '--zc-success-line', purpose: 'Success border' },
      { name: 'warning', cssVar: '--zc-warning', purpose: 'Warning text / icon' },
      { name: 'warning-soft', cssVar: '--zc-warning-soft', purpose: 'Warning background' },
      { name: 'warning-line', cssVar: '--zc-warning-line', purpose: 'Warning border' },
      { name: 'danger', cssVar: '--zc-danger', purpose: 'Error text / icon' },
      { name: 'danger-soft', cssVar: '--zc-danger-soft', purpose: 'Error background' },
      { name: 'danger-line', cssVar: '--zc-danger-line', purpose: 'Error border' },
    ],
  },
  {
    title: 'Chart chrome',
    utilities: ['bg', 'stroke', 'text'],
    tokens: [
      { name: 'chart-bg', cssVar: '--zc-chart-bg', purpose: 'Chart surface' },
      { name: 'grid', cssVar: '--zc-grid', purpose: 'Gridlines' },
      { name: 'band', cssVar: '--zc-band', purpose: 'Alternating period bands' },
      { name: 'axis', cssVar: '--zc-axis', purpose: 'Axis lines' },
      { name: 'axis-label', cssVar: '--zc-axis-label', purpose: 'X-axis tick text' },
      { name: 'axis-title', cssVar: '--zc-axis-title', purpose: 'Y-axis / row labels' },
    ],
  },
  {
    title: 'Chart series',
    utilities: ['bg', 'fill', 'stroke'],
    note: 'Assign in this fixed order, never cycle. A 9th series folds into "Other".',
    tokens: [
      { name: 'chart-1', cssVar: '--zc-chart-1', purpose: 'Series 1 (blue)' },
      { name: 'chart-2', cssVar: '--zc-chart-2', purpose: 'Series 2 (orange)' },
      { name: 'chart-3', cssVar: '--zc-chart-3', purpose: 'Series 3 (aqua)' },
      { name: 'chart-4', cssVar: '--zc-chart-4', purpose: 'Series 4 (yellow)' },
      { name: 'chart-5', cssVar: '--zc-chart-5', purpose: 'Series 5 (magenta)' },
      { name: 'chart-6', cssVar: '--zc-chart-6', purpose: 'Series 6 (green)' },
      { name: 'chart-7', cssVar: '--zc-chart-7', purpose: 'Series 7 (violet)' },
      { name: 'chart-8', cssVar: '--zc-chart-8', purpose: 'Series 8 (red)' },
    ],
  },
  {
    title: 'Diverging',
    utilities: ['bg', 'fill'],
    tokens: [
      { name: 'diverging-neg', cssVar: '--zc-chart-8', purpose: 'Below baseline (red)' },
      { name: 'diverging-mid', cssVar: '--zc-diverging-mid', purpose: 'Neutral midpoint' },
      { name: 'diverging-pos', cssVar: '--zc-chart-1', purpose: 'Above baseline (blue)' },
    ],
  },
  {
    title: 'Sequential',
    utilities: ['bg', 'fill'],
    modeInvariant: true,
    note: 'Magnitude ramp: light = low, dark = high.',
    tokens: [100, 200, 300, 400, 500, 600, 700].map((step) => ({
      name: `seq-${step}`,
      cssVar: `--color-seq-${step}`,
      purpose: `Step ${step}`,
    })),
  },
];
