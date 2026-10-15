// After a new version is deployed, the chunks an open tab was built with are gone, and the host
// answers their addresses with index.html (#63): opening the board then fails. Vite says so with
// `vite:preloadError`; the page reloads once, onto the new version. A second failure soon after is
// something else (offline): the page then says it couldn't load (PageLoadFailed), instead of
// reloading again and again.

const RELOADED_AT = 'zeechart-chunk-reload';
const AGAIN_AFTER_MS = 10_000;

export function reloadOnStaleChunks() {
  window.addEventListener('vite:preloadError', () => {
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(RELOADED_AT)) || 0;
    } catch {
      // No storage: still reload once (this page load's own memory is gone after it anyway).
    }
    if (Date.now() - last < AGAIN_AFTER_MS) return;
    try {
      sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    } catch {
      // Not remembered: at worst one more reload.
    }
    window.location.reload();
  });
}
