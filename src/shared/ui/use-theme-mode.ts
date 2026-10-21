import { useEffect, useState } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

// The choice is remembered in this browser. Storage can be missing or refuse (a private window,
// blocked site data): then the choice simply lasts until the page is reloaded.
const STORAGE_KEY = 'zeechart-theme';

const stored = (): ThemeChoice => {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
};

const apply = (choice: ThemeChoice) => {
  const root = document.documentElement;
  if (choice === 'system') delete root.dataset.theme;
  else root.dataset.theme = choice;
};

/** Puts the remembered choice on the page. Called once before the app first renders (main.tsx). */
export const applyStoredTheme = () => apply(stored());

const readChoice = (): ThemeChoice => {
  const attr = document.documentElement.dataset.theme;
  return attr === 'light' || attr === 'dark' ? attr : 'system';
};

/**
 * Light / Dark / System switch backed by <html data-theme> (see theme.css), remembered in this
 * browser. The attribute is written in the setter, before React re-renders, so anything that reads
 * CSS variables during render sees the new values.
 */
export function useThemeMode() {
  const [choice, setChoiceState] = useState<ThemeChoice>(readChoice);
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches);

  useEffect(() => {
    const query = darkQuery();
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const setChoice = (next: ThemeChoice) => {
    apply(next);
    try {
      if (next === 'system') localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered; it still applies to this page.
    }
    setChoiceState(next);
  };

  const resolved: 'light' | 'dark' = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;

  return { choice, setChoice, resolved };
}
