import { createElement, lazy, Suspense, type ComponentType } from 'react';
import { createBrowserRouter } from 'react-router';
import { SignIn, SignUp } from '../../features/auth';
import { InviteLinkPage } from '../../features/members';
import NotFound from '../../pages/NotFound';
import { useAppStore } from '../../store/app-store';
import { GuestOnly, HomeRedirect, RequireAuth } from './guards';
import { PageLoadFailed, PageLoading } from './page-messages';

// #63: the board (the chart library, Konva, live sync) and the dev page load when first opened, so
// signing in doesn't download them. The rest is small and is the first screen someone sees.
const loadBoard = () => import('../../pages/Board');
const Board = lazy(loadBoard);
const TokenSample = lazy(() => import('../../pages/dev/TokenSample'));

/** A page whose code loads when it is first opened ("Loading…" until then). */
const later = (page: ComponentType) =>
  createElement(Suspense, { fallback: createElement(PageLoading) }, createElement(page));

// Signed in: the board is where they go next, so its code starts downloading now.
useAppStore.subscribe((state, before) => {
  if (state.authStatus === 'signedIn' && before.authStatus !== 'signedIn') {
    void loadBoard().catch(() => undefined);
  }
});

export const router = createBrowserRouter([
  { path: '/', element: createElement(HomeRedirect) },
  { path: '/signin', element: createElement(GuestOnly, null, createElement(SignIn)) },
  { path: '/signup', element: createElement(GuestOnly, null, createElement(SignUp)) },
  // /board, or /board/<project id> with that project selected (see features/projects/use-project-route.ts).
  // It needs a sign-in (see guards.tsx); a link to a project comes back there after signing in.
  {
    path: '/board/:projectId?',
    element: createElement(RequireAuth, null, later(Board)),
    errorElement: createElement(PageLoadFailed),
  },
  // An invitation's secret link: open to anyone (it says what it is for, then asks to sign in).
  { path: '/invite/:token', element: createElement(InviteLinkPage) },
  {
    path: '/token-sample',
    element: later(TokenSample),
    errorElement: createElement(PageLoadFailed),
  },
  { path: '*', element: createElement(NotFound) },
]);
