// Friendly aliases for backend DTOs. Generated source: ./schema.d.ts (npm run api:types).
import type { components } from './schema';

type Schemas = components['schemas'];

export type HealthResponse = Schemas['HealthResponseDto'];
export type Project = Schemas['Project'];
export type CreateProjectDto = Schemas['CreateProjectDto'];
