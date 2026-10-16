import type { Middleware } from 'openapi-fetch';

// The sign-in token, and putting it on every API request.
//
// The token is kept in localStorage so a reload stays signed in (the choice for #50: the app holds
// a Bearer token). The trade-off: scripts on the page can read it, so the app must not run
// third-party scripts or render user content as HTML. Storage can be missing or refuse (a private
// window, blocked site data): then the sign-in lasts until the page is reloaded.

const STORAGE_KEY = 'zeechart-token';
let token: string | null = null;
try {
  token = localStorage.getItem(STORAGE_KEY);
} catch {
  token = null;
}

export const getToken = () => token;

// Counts sign-ins and sign-outs: a load that began under another session (another account, or
// none) drops its answer instead of showing it to whoever is signed in now.
let session = 0;
export const currentSession = () => session;

export function setToken(next: string | null) {
  const was = token;
  if (next !== token) session++;
  token = next;
  try {
    if (next) localStorage.setItem(STORAGE_KEY, next);
    // Only this tab's own: another tab may have signed in since (the storage is shared), and its
    // sign-in is not this tab's to end.
    else if (localStorage.getItem(STORAGE_KEY) === was) localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Not remembered; it still applies until the page is reloaded.
  }
}

/** Called when the API answers 401 to a request that carried a token: the session has ended. */
const expiredListeners = new Set<() => void>();
export const onSessionExpired = (listener: () => void) => {
  expiredListeners.add(listener);
  return () => expiredListeners.delete(listener);
};

// Requests that went out with a token (a 401 to one of them means the token is no longer good).
const withToken = new WeakSet<Request>();

/** The token on every request, and a 401 to one that carried it ending the session (client.ts). */
export const sessionMiddleware: Middleware = {
  onRequest({ request }) {
    // Signing in or up never carries a token, so a wrong password is never taken for an ended
    // session.
    if (!token || /\/auth\/sign(in|up)$/.test(new URL(request.url).pathname)) return;
    request.headers.set('Authorization', `Bearer ${token}`);
    withToken.add(request);
  },
  onResponse({ request, response }) {
    // A wrong password on sign-in is a 401 too, but that request carries no token.
    if (response.status === 401 && withToken.has(request)) {
      expiredListeners.forEach((listener) => listener());
    }
  },
};
