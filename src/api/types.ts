// Friendly aliases for backend DTOs. Generated source: ./schema.d.ts (npm run api:types).
import type { components } from './schema';

type Schemas = components['schemas'];

export type HealthResponse = Schemas['HealthResponseDto'];
// A project as the signed-in user sees it: with their role in it, and who added them and when.
export type Project = Schemas['MyProjectDto'];
export type MemberRole = Schemas['MemberRole'];
export type Member = Schemas['MemberDto'];
export type CreateInvitationDto = Schemas['CreateInvitationDto'];
// Someone invited by email who has no account yet: they join with the invitation's secret link (#30).
export type Invitation = Schemas['InvitationDto'];
export type InviteResult = Schemas['InviteResultDto'];
export type InviteLink = Schemas['InviteLinkDto'];
export type InvitePreview = Schemas['InvitePreviewDto'];
export type AcceptedInvite = Schemas['AcceptedInviteDto'];
// Versions of a whole project (backend #19): saved by themselves as it changes, or by hand.
export type VersionSummary = Schemas['VersionSummaryDto'];
export type Version = Schemas['VersionDto'];
export type RestoreVersionResult = Schemas['RestoreVersionResultDto'];
// Undo and redo of one's own changes in a project.
export type UndoState = Schemas['UndoStateDto'];
export type UndoStep = Schemas['UndoStepDto'];
export type CreateProjectDto = Schemas['CreateProjectDto'];
export type CreateTaskDto = Schemas['CreateTaskDto'];
export type UpdateTaskDto = Schemas['UpdateTaskDto'];
// The contract also lists a task's relations (parent, children, project), but a list or create
// response never includes them, so the app's type leaves them out.
export type Task = Omit<Schemas['Task'], 'parent' | 'children' | 'project'>;
export type CreateDependencyDto = Schemas['CreateDependencyDto'];
export type UpdateDependencyDto = Schemas['UpdateDependencyDto'];
/** How two linked tasks are tied: FS finish to start, SS start to start, FF finish to finish, SF start to finish. */
export type DependencyType = NonNullable<CreateDependencyDto['type']>;
// The relations are left out for the same reason as on `Task`; `type` is narrowed to the four values.
export type Dependency = Omit<Schemas['TaskDependency'], 'fromTask' | 'toTask' | 'type'> & {
  type: DependencyType;
};

// An event of a project: a named stretch of days drawn across the timeline.
// Like a task, a response never includes the relation (the project), so the type leaves it out.
export type ProjectEvent = Omit<Schemas['ProjectEvent'], 'project'>;
export type CreateEventDto = Schemas['CreateEventDto'];
export type UpdateEventDto = Schemas['UpdateEventDto'];

/** The rows of one kind a write changed: as the list endpoint returns them, and the ids it deleted. */
export interface RowChange<Row> {
  upsert: Row[];
  delete: string[];
}

/**
 * Every row a write changed (backend #75): the row it was about and the ones it moved with it
 * (linked tasks pushed, a group stretched, tasks numbered again). A kind it didn't change is absent,
 * so `{}` changed no row. Sent in a live message and in a write's answer; absent when the write
 * changed too much to send (then the project is loaded again).
 */
export interface RowChanges {
  tasks?: RowChange<Task>;
  dependencies?: RowChange<Dependency>;
  events?: RowChange<ProjectEvent>;
  /** The project's own fields (your role in it is per person, so it is not here). */
  project?: Schemas['ProjectFieldsDto'];
}

/** A write's answer: the row it wrote, with every row the write changed (see RowChanges). */
export type Written<Row> = Row & { changes?: RowChanges };

// Accounts and sign-in (backend #31).
export type AuthUser = Schemas['AuthUserDto'];
export type AuthResponse = Schemas['AuthResponseDto'];
export type SignUpDto = Schemas['SignUpDto'];
export type SignInDto = Schemas['SignInDto'];
