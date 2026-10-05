import { useEffect, useState } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

const readChoice = (): ThemeChoice => {
  const attr = document.documentElement.dataset.theme;
  return attr === 'light' || attr === 'dark' ? attr : 'system';
};

/**
 * Light / Dark / System switch backed by <html data-theme> (see theme.css).
 * The attribute is written in the setter, before React re-renders, so
 * anything that reads CSS variables during render sees the new values.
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
    const root = document.documentElement;
    if (next === 'system') delete root.dataset.theme;
    else root.dataset.theme = next;
    setChoiceState(next);
  };

  const resolved: 'light' | 'dark' = choice === 'system' ? (systemDark ? 'dark' : 'light') : choice;

  return { choice, setChoice, resolved };
}
