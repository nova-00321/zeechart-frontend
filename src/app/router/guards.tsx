import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { returnPath, signedOutByChoice } from '../../modules/auth';
import { useAppStore } from '../../shared/store/app-store';

// Which pages need a sign-in (#50). While a stored sign-in is being checked, nothing is decided.

/** A full-page message, for while the stored sign-in is checked or the server can't be reached. */
function SessionMessage({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-page px-gutter text-center text-body text-ink-muted"
    >
      {children}
    </div>
  );
}

function SessionPending() {
  const status = useAppStore((state) => state.authStatus);
  const restoreSession = useAppStore((state) => state.restoreSession);
  if (status === 'unreachable') {
    return (
      <SessionMessage>
        <p>Can't reach the server to check your sign-in.</p>
        <button type="button" className="btn btn-secondary" onClick={() => void restoreSession()}>
          Try again
        </button>
      </SessionMessage>
    );
  }
  return <SessionMessage>Checking your sign-in…</SessionMessage>;
}

/** Only for someone signed in; anyone else goes to Sign in and comes back here afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const status = useAppStore((state) => state.authStatus);
  const location = useLocation();
  if (status === 'signedIn') return children;
  if (status === 'signedOut') {
    // After Sign out, no way back here (it was the last account's page).
    if (signedOutByChoice()) return <Navigate to="/signin" replace />;
    return <Navigate to="/signin" replace state={{ from: location.pathname + location.search }} />;
  }
  return <SessionPending />;
}

/** Sign in / Sign up: someone already signed in goes on (to where they were going). */
export function GuestOnly({ children }: { children: ReactNode }) {
  const status = useAppStore((state) => state.authStatus);
  const location = useLocation();
  if (status === 'signedIn') return <Navigate to={returnPath(location.state)} replace />;
  if (status === 'checking') return <SessionPending />;
  return children;
}

/** `/`: the board when signed in, otherwise Sign in. */
export function HomeRedirect() {
  const status = useAppStore((state) => state.authStatus);
  if (status === 'signedIn') return <Navigate to="/board" replace />;
  if (status === 'signedOut') return <Navigate to="/signin" replace />;
  return <SessionPending />;
}
