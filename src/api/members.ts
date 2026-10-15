import { api } from './client';
import { call, callNoContent, theirs, THEIRS } from './errors';
import type {
  CreateInvitationDto,
  Invitation,
  InviteLink,
  InvitePreview,
  AcceptedInvite,
  InviteResult,
  Member,
  MemberRole,
} from './types';

/** An invite link that is unknown, expired, or whose inviter is no longer an owner (404). */
const LINK_GONE = { 404: theirs('This invite link is no longer valid.') };

/** GET /projects/:id/members: everyone in the project, with their roles, in the order they joined. */
export const listMembers = (projectId: string): Promise<Member[]> =>
  call(
    () => api.GET('/projects/{id}/members', { params: { path: { id: projectId } } }),
    "Couldn't load the members.",
  );

/** PATCH /members/:id: a new role. Owners only; the last owner can't step down (409). */
export const changeRole = (id: string, role: MemberRole): Promise<Member> =>
  call(
    () => api.PATCH('/members/{id}', { params: { path: { id } }, body: { role } }),
    "Couldn't change the role.",
    { 409: THEIRS },
  );

/**
 * DELETE /members/:id: take someone out of the project (owners), or leave it yourself (anyone).
 * The last owner can't leave (409).
 */
export const removeMember = (id: string) =>
  callNoContent(
    () => api.DELETE('/members/{id}', { params: { path: { id } } }),
    "Couldn't remove them.",
    { byStatus: { 409: THEIRS } },
  );

/**
 * POST /projects/:id/invitations: invite by email (owners). Someone with an account is added at
 * once (`added`); for anyone else an invitation waits until they sign up with that email
 * (`invited`). 409 when they are already a member or already invited.
 */
export const inviteMember = (projectId: string, body: CreateInvitationDto): Promise<InviteResult> =>
  call(
    () => api.POST('/projects/{id}/invitations', { params: { path: { id: projectId } }, body }),
    "Couldn't invite them.",
    { 409: THEIRS },
  );

/** GET /projects/:id/invitations: the invitations still waiting for someone to sign up. */
export const listInvitations = (projectId: string): Promise<Invitation[]> =>
  call(
    () => api.GET('/projects/{id}/invitations', { params: { path: { id: projectId } } }),
    "Couldn't load the invitations.",
  );

/** DELETE /invitations/:id: cancel a pending invitation (owners). */
export const cancelInvitation = (id: string) =>
  callNoContent(
    () => api.DELETE('/invitations/{id}', { params: { path: { id } } }),
    "Couldn't cancel the invitation.",
  );

/**
 * POST /invitations/:id/link: a new secret link for a pending invitation (owners); the old one
 * stops working. Its secret is answered this once.
 */
export const renewInviteLink = (id: string): Promise<InviteLink> =>
  call(
    () => api.POST('/invitations/{id}/link', { params: { path: { id } } }),
    "Couldn't make a new link.",
  );

/**
 * POST /invites/preview: what an invite link is for (no sign-in needed). 404: unknown, expired, or
 * its inviter is no longer an owner. (A POST: the secret stays out of URLs and logs.)
 */
export const previewInvite = (token: string): Promise<InvitePreview> =>
  call(
    () => api.POST('/invites/preview', { body: { token } }),
    "Couldn't open the invite link.",
    LINK_GONE,
  );

/**
 * POST /invites/accept: join the project of an invite link (signed in). Answers its id, and whether
 * they were in it already (then the link is left for the person it is for).
 */
export const acceptInvite = (token: string): Promise<AcceptedInvite> =>
  call(
    () => api.POST('/invites/accept', { body: { token } }),
    "Couldn't join the project.",
    LINK_GONE,
  );
