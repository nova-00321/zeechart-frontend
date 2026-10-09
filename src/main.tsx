import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// IBM Plex Sans, self-hosted (no Google Fonts request). Weights used by the type scale.
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import './index.css';
import App from './App.tsx';
import { applyStoredTheme } from './pages/TokenSample/useThemeMode';

// The remembered Light / Dark choice, before anything is drawn (no flash of the other theme).
applyStoredTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
