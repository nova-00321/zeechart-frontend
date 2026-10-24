import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { useAppStore } from '../../../shared/store/app-store';
import { AuthLayout, FormError } from '../../auth';
import type { InviteLinkPreview } from '../member-slice';

// /invite/<token>: an invitation's secret link (backend #20). Anyone may open it: it says who
// invited them to which project, as what. Signed out, they sign up (or in) and come back here;
// signed in, Join makes them a member and opens the project. The link works once, until it expires;
// someone already in the project doesn't use it up.

const ROLE = { owner: 'an owner', editor: 'an editor', viewer: 'a viewer' } as const;

type Loaded = { state: 'loading' } | InviteLinkPreview;

export default function InviteLinkPage() {
  const { token = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const authStatus = useAppStore((state) => state.authStatus);
  const previewInvite = useAppStore((state) => state.previewInvite);
  const acceptInvite = useAppStore((state) => state.acceptInvite);
  const restoreSession = useAppStore((state) => state.restoreSession);
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [joining, setJoining] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void previewInvite(token).then((preview) => current && setLoaded(preview));
    return () => {
      current = false;
    };
  }, [token, attempt, previewInvite]);

  const retry = useCallback(() => {
    setLoaded({ state: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  const join = async () => {
    setJoining(true);
    setRefused(null);
    const joined = await acceptInvite(token);
    if ('refused' in joined) {
      setRefused(joined.refused);
      setJoining(false);
      return;
    }
    void navigate(joined.listed ? `/board/${joined.projectId}` : '/board', { replace: true });
  };

  // Sign in or up, then back here (see returnPath).
  const back = { from: location.pathname };
  const toBoard = (
    <Link to="/board" className="font-medium text-accent-strong">
      Go to your board
    </Link>
  );

  if (loaded.state === 'loading') {
    return (
      <AuthLayout title="Opening the invite…" subtitle="One moment." footer={null}>
        <p role="status" className="sr-only">
          Loading
        </p>
      </AuthLayout>
    );
  }
  if (loaded.state === 'gone') {
    return (
      <AuthLayout
        title="This invite link doesn't work"
        subtitle="It was used already, cancelled, replaced by a new one, or it expired. Ask for a new one."
        footer={toBoard}
      >
        <FormError message={loaded.message} />
      </AuthLayout>
    );
  }
  if (loaded.state === 'failed') {
    return (
      <AuthLayout title="Couldn't open the invite" subtitle={loaded.message} footer={toBoard}>
        <button type="button" className="btn w-full btn-primary" onClick={retry}>
          Try again
        </button>
      </AuthLayout>
    );
  }

  const { preview } = loaded;
  const who = preview.invitedByName ?? 'Someone';
  return (
    <AuthLayout
      title={`Join “${preview.projectName}”`}
      subtitle={`${who} invited you to work on it as ${ROLE[preview.role]}.`}
      footer={authStatus === 'signedIn' ? toBoard : null}
    >
      <div className="flex flex-col gap-3">
        <FormError message={refused} />
        {authStatus === 'signedIn' ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={joining}
            onClick={() => void join()}
          >
            {joining ? 'Joining…' : `Join “${preview.projectName}”`}
          </button>
        ) : authStatus === 'signedOut' ? (
          <>
            <Link to="/signup" state={back} className="btn btn-primary">
              Create an account to join
            </Link>
            <Link to="/signin" state={back} className="btn btn-secondary">
              I have an account: sign in
            </Link>
          </>
        ) : authStatus === 'unreachable' ? (
          <>
            <p className="text-body text-ink-muted">
              Can't reach the server to check your sign-in.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void restoreSession()}
            >
              Try again
            </button>
          </>
        ) : (
          <p className="text-body text-ink-muted">Checking your sign-in…</p>
        )}
      </div>
    </AuthLayout>
  );
}
