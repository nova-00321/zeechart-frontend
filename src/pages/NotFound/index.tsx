import { Link, useLocation, useNavigate } from 'react-router';
import { useAppStore } from '../../shared/store/app-store';

// Any address the app doesn't have. Says which one, and offers a way on: the board when signed
// in, Sign in otherwise, or back to the page before.
const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const signedIn = useAppStore((state) => state.authStatus === 'signedIn');
  // A page opened from outside (a link, a typed address) has nothing in the app to go back to.
  const canGoBack = location.key !== 'default';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-page px-gutter py-10">
      <Link to="/" className="mb-6 text-title text-ink">
        Zee<span className="text-accent-strong">Chart</span>
      </Link>
      <main className="w-full max-w-md rounded-xl border border-line bg-card p-6 text-center shadow-card">
        <p className="text-caption font-semibold tracking-wide text-accent-strong uppercase">
          Error 404
        </p>
        <h1 className="mt-2 text-lead font-semibold text-balance text-ink">Page not found</h1>
        <p className="mt-2 text-body text-ink-muted">
          There is no page at{' '}
          <code className="rounded bg-field px-1.5 py-0.5 break-all text-ink">
            {location.pathname}
          </code>
          . It may have moved, or the address may be mistyped.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {canGoBack && (
            <button type="button" className="btn btn-secondary" onClick={() => void navigate(-1)}>
              Go back
            </button>
          )}
          <Link to={signedIn ? '/board' : '/signin'} className="btn btn-primary">
            {signedIn ? 'Go to your board' : 'Sign in'}
          </Link>
        </div>
      </main>
    </div>
  );
};

export default NotFound;
