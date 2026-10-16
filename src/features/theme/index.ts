// The public face of features/theme: what the rest of the app uses from it. Anything
// else in this folder is internal; other features import from here, never from the files.
export { default as ThemeSwitch } from './ThemeSwitch';
export { applyStoredTheme, type ThemeChoice, useThemeMode } from './use-theme-mode';
