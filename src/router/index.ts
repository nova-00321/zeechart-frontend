import { createElement } from 'react';
import { createBrowserRouter } from 'react-router';
import Auth from '../pages/Auth';
import TokenSample from '../pages/token-sample';
import NotFound from '../pages/NotFound';

export const router = createBrowserRouter([
  { path: '/', element: createElement(Auth) },
  { path: '/token-sample', element: createElement(TokenSample) },
  { path: '*', element: createElement(NotFound) },
]);
