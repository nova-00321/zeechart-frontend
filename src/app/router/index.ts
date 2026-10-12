import { createElement } from 'react';
import { createBrowserRouter } from 'react-router';
import { SignIn, SignUp } from '../../features/auth';
import { InviteLinkPage } from '../../features/members';

import Board from '../../pages/Board';
import TokenSample from '../../pages/dev/TokenSample';
import NotFound from '../../pages/NotFound';
import { GuestOnly, HomeRedirect, RequireAuth } from './guards';

export const router = createBrowserRouter([
  { path: '/', element: createElement(HomeRedirect) },
  { path: '/signin', element: createElement(GuestOnly, null, createElement(SignIn)) },
  { path: '/signup', element: createElement(GuestOnly, null, createElement(SignUp)) },
  // /board, or /board/<project id> with that project selected (see features/projects/use-project-route.ts).
  // It needs a sign-in (see guards.tsx); a link to a project comes back there after signing in.
  {
    path: '/board/:projectId?',
    element: createElement(RequireAuth, null, createElement(Board)),
  },
  // An invitation's secret link: open to anyone (it says what it is for, then asks to sign in).
  { path: '/invite/:token', element: createElement(InviteLinkPage) },
  { path: '/token-sample', element: createElement(TokenSample) },
  { path: '*', element: createElement(NotFound) },
]);
