import type { ClientPathsWithMethod, MaybeOptionalInit, MethodResponse } from 'openapi-fetch';
import { messages } from '../store/message-store';
import type { api as bareApi } from './core/base-client';
import { api } from './core/client';
import {
  ApiError,
  call,
  callNoContent,
  ConflictError,
  DEFAULT_MESSAGE,
  type ByStatus,
} from './core/errors';
import { messageFor } from './messages';
import type { paths } from './types/schema';
import type { Dependency, ProjectEvent, Task, Written } from './types';

// The one place every request is made: `send(verb, route, { params, body })`, for example
// `send('post', ROUTES.auth.signIn, { body })`. The route is one of api/routes.ts, and `params` and
// `body` are what that route and verb need (checked against types/schema.d.ts). A failure throws an
// ApiError saying what went wrong in the words listed for the route (api/messages.ts), and is also
// kept in the message store.

export type Verb = 'get' | 'post' | 'patch' | 'delete';
type ApiClient = typeof bareApi;

/** Every path of the contract that has the verb (`'/tasks/{id}'`). */
export type PathOf<V extends Verb> = ClientPathsWithMethod<ApiClient, V>;

/** What a failed call says: the usual text, and what a status says instead. */
export interface PathMessage {
  fallback: string;
  byStatus?: ByStatus;
  /** `delete` only: statuses that count as done (404 for a row that is already gone). */
  alsoDone?: readonly number[];
}

/** Per call: its own words instead of the path's. */
export interface CallOptions {
  fallback?: string;
  byStatus?: ByStatus;
}

type InitOf<V extends Verb, P extends PathOf<V>> = MaybeOptionalInit<paths[P & keyof paths], V> &
  CallOptions;

/** `params` and `body` as the path needs them: asked for when the path has any, else left out. */
export type ArgsOf<V extends Verb, P extends PathOf<V>> =
  object extends InitOf<V, P> ? [init?: InitOf<V, P>] : [init: InitOf<V, P>];

// The contract lists a row's relations, but an answer never carries them, and a write's answer
// carries the rows it changed: the app's types for those answers.
interface Answers {
  'get /tasks': Task[];
  'post /tasks': Written<Task>;
  'patch /tasks/{id}': Written<Task>;
  'patch /tasks/{id}/move': Written<Task>;
  'patch /tasks/{id}/type': Written<Task>;
  'get /dependencies': Dependency[];
  'post /dependencies': Written<Dependency>;
  'patch /dependencies/{id}': Written<Dependency>;
  'get /events': ProjectEvent[];
  'post /events': Written<ProjectEvent>;
  'patch /events/{id}': Written<ProjectEvent>;
}

export type DataOf<V extends Verb, P extends PathOf<V>> = `${V} ${P}` extends keyof Answers
  ? Answers[`${V} ${P}`]
  : NonNullable<MethodResponse<ApiClient, V, P>>;

type Fetch = (path: string, init: unknown) => Promise<{ response: Response }>;

const record = (error: unknown, path: string) => {
  if (error instanceof ConflictError) {
    messages.warning(error.message, { path, status: error.status });
  } else if (error instanceof ApiError) {
    messages.error(error.message, { path, status: error.status });
  }
};

/** Makes the call: answers its data (nothing for a delete), or throws an ApiError. */
export function send<V extends Verb, P extends PathOf<V>>(
  verb: V,
  path: P,
  ...args: ArgsOf<V, P>
): Promise<V extends 'delete' ? void : DataOf<V, P>>;
// The typed view is the signature above; here the path and the answer are plain, as the contract's
// union of paths is too large for the compiler to work out inside the body.
export async function send(verb: Verb, path: string, init?: unknown): Promise<unknown> {
  const message = messageFor(verb, path);
  const { fallback: own, byStatus: ownByStatus, ...fetchInit } = (init ?? {}) as CallOptions;
  const fallback = own ?? message?.fallback ?? DEFAULT_MESSAGE;
  const byStatus = { ...message?.byStatus, ...ownByStatus };
  const methods = api as unknown as Record<string, Fetch>;
  const run = () => methods[verb.toUpperCase()]!(path, fetchInit);
  try {
    if (verb === 'delete') {
      await callNoContent(run, fallback, { byStatus, alsoDone: message?.alsoDone });
      return undefined;
    }
    return await call(run as never, fallback, byStatus);
  } catch (error) {
    record(error, path);
    throw error;
  }
}
