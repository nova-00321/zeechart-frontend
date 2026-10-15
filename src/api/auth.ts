import { api } from './client';
import { call } from './errors';
import type { AuthResponse, AuthUser, SignInDto, SignUpDto } from './types';

/** POST /auth/signup. A taken email is 409. */
export const signUp = (body: SignUpDto): Promise<AuthResponse> =>
  call(() => api.POST('/auth/signup', { body }), "Couldn't create the account. Try again.", {
    409: 'An account with this email already exists.',
  });

/** POST /auth/signin. A wrong email or password is 401 (the same message for both). */
export const signIn = (body: SignInDto): Promise<AuthResponse> =>
  call(() => api.POST('/auth/signin', { body }), "Couldn't sign in. Try again.", {
    401: 'The email or password is incorrect.',
  });

/** GET /auth/me: who the stored token belongs to. 401 when it is no longer good. */
export const me = (): Promise<AuthUser> =>
  call(() => api.GET('/auth/me'), "Couldn't check the sign-in.");
