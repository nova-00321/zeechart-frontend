import createClient from 'openapi-fetch';
import type { paths } from './schema';

// Typed API client: paths, params and response bodies come from the backend's OpenAPI spec.
export const api = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL,
});
