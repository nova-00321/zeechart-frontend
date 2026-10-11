import { api } from './client';
import { ApiError, failureMessage, messageFromBody, request } from './errors';
import type { AddMemberDto, Member, MemberRole } from './types';

/**
 * POST /projects/:id/members: add someone who has an account, by the email they signed up with
 * (an editor unless `role` says otherwise). Only a project's owners may.
 */
export async function addMember(projectId: string, body: AddMemberDto): Promise<Member> {
  const { data, error, response } = await request(() =>
    api.POST('/projects/{id}/members', { params: { path: { id: projectId } }, body }),
  );
  if (data === undefined) {
    // 404: no account with that email; 409: already a member. The server says which, by name.
    const message =
      response.status === 404 || response.status === 409
        ? (messageFromBody(error) ?? "Couldn't invite them.")
        : failureMessage(response.status, error, "Couldn't invite them.");
    throw new ApiError(message, response.status);
  }
  return data;
}

/** GET /projects/:id/members: everyone in the project, with their roles, in the order they joined. */
export async function listMembers(projectId: string): Promise<Member[]> {
  const { data, error, response } = await request(() =>
    api.GET('/projects/{id}/members', { params: { path: { id: projectId } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load the members."),
      response.status,
    );
  }
  return data;
}

/** PATCH /members/:id: a new role. Owners only; the last owner can't step down (409). */
export async function changeRole(id: string, role: MemberRole): Promise<Member> {
  const { data, error, response } = await request(() =>
    api.PATCH('/members/{id}', { params: { path: { id } }, body: { role } }),
  );
  if (data === undefined) {
    const message =
      response.status === 409
        ? (messageFromBody(error) ?? "Couldn't change the role.")
        : failureMessage(response.status, error, "Couldn't change the role.");
    throw new ApiError(message, response.status);
  }
  return data;
}

/**
 * DELETE /members/:id: take someone out of the project (owners), or leave it yourself (anyone).
 * The last owner can't leave (409).
 */
export async function removeMember(id: string): Promise<void> {
  const { error, response } = await request(() =>
    api.DELETE('/members/{id}', { params: { path: { id } } }),
  );
  if (!response.ok) {
    const message =
      response.status === 409
        ? (messageFromBody(error) ?? "Couldn't remove them.")
        : failureMessage(response.status, error, "Couldn't remove them.");
    throw new ApiError(message, response.status);
  }
}
