import createClient from 'openapi-fetch';
import type { paths } from '../types/schema';

// The bare API client, before any middleware. client.ts adds the middleware (in one place, in
// order) and is what the rest of the app imports. Only the middleware modules (session.ts,
// row-versions.ts) import this file, so client.ts can import them without the two importing each
// other (#76).

/** Where the API is (every request's URL starts with it). */
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

export const api = createClient<paths>({ baseUrl: API_BASE_URL });
