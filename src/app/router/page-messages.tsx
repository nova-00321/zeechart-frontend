import type { ReactNode } from 'react';

// What a route shows while its code downloads, and when it can't be loaded (#63: the board and the
// dev page load when first opened). Full page, like the sign-in check in guards.tsx.

function PageMessage({ role, children }: { role: 'status' | 'alert'; children: ReactNode }) {
  return (
    <div
      role={role}
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-page px-gutter text-center text-body text-ink-muted"
    >
      {children}
    </div>
  );
}

/** The page's code is on its way. */
export function PageLoading() {
  return <PageMessage role="status">Loading…</PageMessage>;
}

/**
 * The page couldn't be shown: its code didn't load (offline, or a new version replaced it and the
 * reload in stale-chunks.ts didn't help), or it failed while drawing. A reload starts it afresh.
 */
export function PageLoadFailed() {
  return (
    <PageMessage role="alert">
      <p>Couldn't load this page.</p>
      <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>
        Reload
      </button>
    </PageMessage>
  );
}
