/**
 * Where to go after signing in or up: the page that sent the visitor to Sign in (see RequireAuth,
 * app/router/guards.tsx), or the board. Only a path on this site, never another site.
 */
export const returnPath = (state: unknown) => {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
    ? from
    : '/board';
};
