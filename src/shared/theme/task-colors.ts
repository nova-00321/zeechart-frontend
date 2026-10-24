// Colors a task can have. Tasks store the hex string, so these are fixed values: the light-mode
// values of the categorical chart tokens (--zc-chart-1 to -8 in src/shared/theme/theme.css), in their
// fixed order. Keep in sync with that file.

export interface TaskColor {
  name: string;
  /** #rrggbb, the format the API accepts. */
  value: string;
}

export const TASK_COLORS: readonly TaskColor[] = [
  { name: 'Blue', value: '#2a78d6' },
  { name: 'Orange', value: '#eb6834' },
  { name: 'Aqua', value: '#1baf7a' },
  { name: 'Yellow', value: '#eda100' },
  { name: 'Magenta', value: '#e87ba4' },
  { name: 'Green', value: '#008300' },
  { name: 'Violet', value: '#4a3aa7' },
  { name: 'Red', value: '#e34948' },
];

export const DEFAULT_TASK_COLOR = '#2a78d6';
