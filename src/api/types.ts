// Friendly aliases for backend DTOs. Generated source: ./schema.d.ts (npm run api:types).
import type { components } from './schema';

type Schemas = components['schemas'];

export type HealthResponse = Schemas['HealthResponseDto'];
export type Project = Schemas['Project'];
export type CreateProjectDto = Schemas['CreateProjectDto'];
export type CreateTaskDto = Schemas['TaskDto'];
export type UpdateTaskDto = Schemas['UpdateTaskDto'];
// The contract also lists a task's relations (parent, children, project), but a list or create
// response never includes them, so the app's type leaves them out.
export type Task = Omit<Schemas['Task'], 'parent' | 'children' | 'project'>;
