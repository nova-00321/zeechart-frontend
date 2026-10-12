import { api } from './client';
import { ApiError, failureMessage, messageFromBody, request } from './errors';
import type {
  AddMemberDto,
  Invitation,
  InviteLink,
  InvitePreview,
  AcceptedInvite,
  InviteResult,
  Member,
  MemberRole,
} from './types';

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

/**
 * POST /projects/:id/invitations: invite by email (owners). Someone with an account is added at
 * once (`added`); for anyone else an invitation waits until they sign up with that email
 * (`invited`). 409 when they are already a member or already invited.
 */
export async function inviteMember(projectId: string, body: AddMemberDto): Promise<InviteResult> {
  const { data, error, response } = await request(() =>
    api.POST('/projects/{id}/invitations', { params: { path: { id: projectId } }, body }),
  );
  if (data === undefined) {
    const message =
      response.status === 409
        ? (messageFromBody(error) ?? "Couldn't invite them.")
        : failureMessage(response.status, error, "Couldn't invite them.");
    throw new ApiError(message, response.status);
  }
  return data;
}

/** GET /projects/:id/invitations: the invitations still waiting for someone to sign up. */
export async function listInvitations(projectId: string): Promise<Invitation[]> {
  const { data, error, response } = await request(() =>
    api.GET('/projects/{id}/invitations', { params: { path: { id: projectId } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't load the invitations."),
      response.status,
    );
  }
  return data;
}

/** DELETE /invitations/:id: cancel a pending invitation (owners). */
export async function cancelInvitation(id: string): Promise<void> {
  const { error, response } = await request(() =>
    api.DELETE('/invitations/{id}', { params: { path: { id } } }),
  );
  if (!response.ok) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't cancel the invitation."),
      response.status,
    );
  }
}

/**
 * POST /invitations/:id/link: a new secret link for a pending invitation (owners); the old one
 * stops working. Its secret is answered this once.
 */
export async function renewInviteLink(id: string): Promise<InviteLink> {
  const { data, error, response } = await request(() =>
    api.POST('/invitations/{id}/link', { params: { path: { id } } }),
  );
  if (data === undefined) {
    throw new ApiError(
      failureMessage(response.status, error, "Couldn't make a new link."),
      response.status,
    );
  }
  return data;
}

/**
 * POST /invites/preview: what an invite link is for (no sign-in needed). 404: unknown, expired, or
 * its inviter is no longer an owner. (A POST: the secret stays out of URLs and logs.)
 */
export async function previewInvite(token: string): Promise<InvitePreview> {
  const { data, error, response } = await request(() =>
    api.POST('/invites/preview', { body: { token } }),
  );
  if (data === undefined) {
    const message =
      response.status === 404
        ? (messageFromBody(error) ?? 'This invite link is no longer valid.')
        : failureMessage(response.status, error, "Couldn't open the invite link.");
    throw new ApiError(message, response.status);
  }
  return data;
}

/**
 * POST /invites/accept: join the project of an invite link (signed in). Answers its id, and whether
 * they were in it already (then the link is left for the person it is for).
 */
export async function acceptInvite(token: string): Promise<AcceptedInvite> {
  const { data, error, response } = await request(() =>
    api.POST('/invites/accept', { body: { token } }),
  );
  if (data === undefined) {
    const message =
      response.status === 404
        ? (messageFromBody(error) ?? 'This invite link is no longer valid.')
        : failureMessage(response.status, error, "Couldn't join the project.");
    throw new ApiError(message, response.status);
  }
  return data;
}
