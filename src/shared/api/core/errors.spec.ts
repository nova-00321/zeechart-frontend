import { beforeAll, describe, expect, it, vi } from 'vitest';
import type * as Errors from './errors';
import { memoryStorage } from '../../test/helpers';

// What a failed request says to the user: the server's own words where they help, a plain sentence
// where they don't, and a refused save (409 conflict) as its own kind of error.

let errors: typeof Errors;

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage());
  errors = await import('./errors');
});

/** What openapi-fetch resolves with: the answer and its error body, if any. */
const result = (status: number, error?: unknown) => ({
  response: new Response(null, { status }),
  error,
});

describe('failureMessage', () => {
  it("uses the server's words for a bad request (400) or a role that can't (403)", () => {
    expect(
      errors.failureMessage(
        400,
        { message: 'The end date must not be before the start date' },
        'x',
      ),
    ).toBe('The end date must not be before the start date');
    expect(errors.failureMessage(403, { message: ['Only an owner', 'of this project'] }, 'x')).toBe(
      'Only an owner. of this project',
    );
    expect(errors.failureMessage(400, {}, 'Couldn’t save')).toBe('Couldn’t save');
  });

  it("says the server had a problem for any 5xx, and the caller's sentence otherwise", () => {
    expect(errors.failureMessage(500, { message: 'stack trace' }, 'x')).toBe(
      'The server ran into a problem. Try again in a moment.',
    );
    expect(errors.failureMessage(404, { message: 'Not found' }, 'Couldn’t find it')).toBe(
      'Couldn’t find it',
    );
  });
});

describe('request', () => {
  it('turns a network failure into "Can\'t reach the server"', async () => {
    const failed = errors.request(() => Promise.reject(new TypeError('Failed to fetch')));
    await expect(failed).rejects.toBeInstanceOf(errors.ApiError);
    await expect(failed).rejects.toThrow(
      "Can't reach the server. Check that the backend is running.",
    );
  });

  it('turns a refused save (409 conflict) into a ConflictError with what the server said', async () => {
    const refused = errors.request(() =>
      Promise.resolve(
        result(409, { message: 'Bob changed the name meanwhile', details: { conflict: true } }),
      ),
    );
    await expect(refused).rejects.toBeInstanceOf(errors.ConflictError);
    await expect(refused).rejects.toMatchObject({
      message: 'Bob changed the name meanwhile',
      status: 409,
    });
  });

  it('leaves any other answer to the caller, a 409 that is not a conflict included', async () => {
    const taken = result(409, { message: 'You already have a project with this name' });
    await expect(errors.request(() => Promise.resolve(taken))).resolves.toBe(taken);
    const ok = result(200);
    await expect(errors.request(() => Promise.resolve(ok))).resolves.toBe(ok);
  });

  it('says "Can\'t reach the server" for each browser\'s own fetch failure', async () => {
    for (const message of [
      'Failed to fetch', // Chrome, Edge
      'NetworkError when attempting to fetch resource.', // Firefox
      'Load failed', // Safari
      'fetch failed', // Node
    ]) {
      await expect(
        errors.request(() => Promise.reject(new TypeError(message))),
      ).rejects.toMatchObject({
        name: 'ApiError',
        message: "Can't reach the server. Check that the backend is running.",
      });
    }
  });

  it('lets a TypeError that is a bug through as it is, not as "Can\'t reach the server" (#76)', async () => {
    const bug = new TypeError("Cannot read properties of undefined (reading 'version')");
    await expect(errors.request(() => Promise.reject(bug))).rejects.toBe(bug);
  });

  it('passes any other error on as it is', async () => {
    const boom = new Error('boom');
    await expect(errors.request(() => Promise.reject(boom))).rejects.toBe(boom);
  });
});
