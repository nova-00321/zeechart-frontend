import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// IBM Plex Sans, self-hosted (no Google Fonts request). Weights used by the type scale.
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '../shared/theme/index.css';
import App from './App.tsx';
import { reloadOnStaleChunks } from './stale-chunks';
import { applyStoredTheme } from '../shared/ui/hooks/use-theme-mode';
import { useAppStore } from '../shared/store/app-store';

// The remembered Light / Dark choice, before anything is drawn (no flash of the other theme).
applyStoredTheme();
// A page whose code was replaced by a newer release since this tab opened: load the new release.
reloadOnStaleChunks();
// A stored sign-in is checked with the server once, on start (not in an effect: React runs those twice
// in development).
void useAppStore.getState().restoreSession();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
