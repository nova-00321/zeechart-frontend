import { useEffect, useState } from 'react';

/**
 * Full screen: the chart panel covers the whole window, and the browser goes full screen with it
 * (Esc leaves both). The panel is laid over the page and not itself made the full-screen element:
 * the date picker, tooltips and dialogs are drawn on the page body, and a full-screen element hides
 * them.
 */
export function useFullscreenPanel() {
  const [expanded, setExpanded] = useState(false);
  const toggleExpanded = () => {
    if (expanded) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      setExpanded(false);
    } else {
      // Without full screen (refused, or not supported) the panel still fills the window.
      void document.documentElement.requestFullscreen?.().catch(() => undefined);
      setExpanded(true);
    }
  };
  useEffect(() => {
    if (!expanded) return;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setExpanded(false);
    };
    const onKey = (event: KeyboardEvent) => {
      // When the browser is not full screen it does not take Esc itself, so the panel does.
      if (event.key === 'Escape' && !document.fullscreenElement && !event.defaultPrevented) {
        setExpanded(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [expanded]);
  return { expanded, toggleExpanded };
}
