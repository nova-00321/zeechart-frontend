import { api } from './client';
import { ApiError, failureMessage, request } from './errors';
import type { AuthResponse, AuthUser, SignInDto, SignUpDto } from './types';

/** POST /auth/signup. A taken email is 409. */
export async function signUp(body: SignUpDto): Promise<AuthResponse> {
  const { data, error, response } = await request(() => api.POST('/auth/signup', { body }));
  if (data === undefined) {
    const message =
      response.status === 409
        ? 'An account with this email already exists.'
        : failureMessage(response.status, error, "Couldn't create the account. Try again.");
    throw new ApiError(message, response.status);
  }
  return data;
}

/** POST /auth/signin. A wrong email or password is 401 (the same message for both). */
export async function signIn(body: SignInDto): Promise<AuthResponse> {
  const { data, error, response } = await request(() => api.POST('/auth/signin', { body }));
  if (data === undefined) {
    const message =
      response.status === 401
        ? 'The email or password is incorrect.'
        : failureMessage(response.status, error, "Couldn't sign in. Try again.");
    throw new ApiError(message, response.status);
  }
  return data;
}

/** GET /auth/me: who the stored token belongs to. 401 when it is no longer good. */
export async function me(): Promise<AuthUser> {
  const { data, error, response } = await request(() => api.GET('/auth/me'));
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't check the sign-in."),
      response.status,
    );
  }
  return data;
}
