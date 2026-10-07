import { createElement } from 'react';
import { createBrowserRouter } from 'react-router';
import Auth from '../pages/Auth';
import Board from '../pages/Board';
import TokenSample from '../pages/TokenSample';
import NotFound from '../pages/NotFound';

export const router = createBrowserRouter([
  { path: '/', element: createElement(Auth) },
  { path: '/board', element: createElement(Board) },
  { path: '/token-sample', element: createElement(TokenSample) },
  { path: '*', element: createElement(NotFound) },
]);
