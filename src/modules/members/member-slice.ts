import { ROUTES } from '../../shared/api/routes';
import type { StateCreator } from 'zustand';
import { ApiError } from '../../shared/api/core/errors';
import { send } from '../../shared/api';
import { currentSession } from '../../shared/api/core/session';
import type {
  Invitation,
  InvitePreview,
  InviteResult,
  Member,
  MemberRole,
  Project,
} from '../../shared/api/types';
import { loadOrder } from '../../shared/store/load-order';
import { toast } from '../../shared/store/toast-store';
import { copyLink, inviteUrl } from './lib/invite-link';
import type { AuthSlice } from '../auth';
import type { ProjectSlice } from '../projects';

export interface MemberSlice {
  /** The members of `membersOf` (the project they were loaded for), in the order they joined. */
  members: Member[];
  membersOf: string | null;
  /** Its pending invitations (people with no account yet), oldest first. */
  invitations: Invitation[];
  /** Ids of members (or invitations) being saved or removed. */
  savingRoles: string[];
  /**
   * Load the members of a project and its invitations, quietly (no loading state): when its panel
   * opens, and when the live connection says they changed. Resolves false when it failed.
   */
  fetchMembers: (projectId: string) => Promise<boolean>;
  /** Give a member another role (owners only). Resolves true on success. */
  changeMemberRole: (id: string, role: MemberRole) => Promise<boolean>;
  /**
   * Take a member out of the project (owners), or, for your own row, leave it (anyone). Leaving
   * drops the project from your list. Resolves true on success.
   */
  removeMember: (member: Member) => Promise<boolean>;
  /** Cancel a pending invitation (owners). Resolves true on success. */
  cancelInvitation: (invitation: Invitation) => Promise<boolean>;
  /** A new link for a pending invitation (owners), copied; the old one stops working. */
  renewInviteLink: (invitation: Invitation) => Promise<boolean>;
  /**
   * Take a member, or an invitation, off the list now (the live connection says they left, were
   * removed, or the invitation was cancelled).
   */
  forgetMember: (id: string) => void;
  /**
   * Invite someone to a project by email, as an editor (owners): someone with an account is added
   * at once; for someone without one the answer carries the secret link (shown once). Resolves the
   * server's answer, or the reason it refused.
   */
  inviteMember: (
    project: Pick<Project, 'id' | 'name'>,
    email: string,
  ) => Promise<{ result: InviteResult } | { refused: string }>;
  /** What an invite link is for, as its page shows it (anyone, signed in or not). */
  previewInvite: (token: string) => Promise<InviteLinkPreview>;
  /**
   * Join a project with an invite link (signed in), then load your projects. Resolves the project
   * and whether it is in the list now, or the reason it was refused.
   */
  acceptInvite: (
    token: string,
  ) => Promise<{ projectId: string; listed: boolean } | { refused: string }>;
}

/** An invite link, opened. */
export type InviteLinkPreview =
  // The link no longer works (used, cancelled, replaced, expired): nothing to try again.
  | { state: 'gone'; message: string }
  // It couldn't be asked (no connection, the server down): worth another try.
  | { state: 'failed'; message: string }
  | { state: 'ready'; preview: InvitePreview };

/** Projects you left from this tab: live-sync does not say "an owner removed you" for them. */
export const leftHere = new Set<string>();

// The loads of the members list (on opening it, and after a change): a late, older answer is dropped.
const memberLoads = loadOrder();

export const createMemberSlice: StateCreator<
  MemberSlice & ProjectSlice & AuthSlice,
  [],
  [],
  MemberSlice
> = (set, get) => ({
  members: [],
  membersOf: null,
  invitations: [],
  savingRoles: [],

  fetchMembers: async (projectId) => {
    const asked = currentSession();
    const load = memberLoads.start();
    try {
      // The invitations are a bonus: if only they fail, the members still show (with the ones
      // known before, for this project).
      const [members, invitations] = await Promise.all([
        send('get', ROUTES.projects.members, { params: { path: { id: projectId } } }),
        send('get', ROUTES.projects.invitations, { params: { path: { id: projectId } } }).catch(
          (error: unknown) => {
            if (!(error instanceof ApiError)) console.error(error);
            return get().membersOf === projectId ? get().invitations : [];
          },
        ),
      ]);
      // Signed out meanwhile, or another project is on screen now (its own answer counts):
      // dropped, so a late answer can't take the panel back to this project.
      if (currentSession() !== asked) return true;
      if (projectId !== get().selectedProjectId) return true;
      // A newer load already answered (the list loaded again after a change): this is older.
      if (!memberLoads.show(load)) return true;
      set({ members, invitations, membersOf: projectId });
      return true;
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      return false;
    }
  },

  changeMemberRole: async (id, role) => {
    if (get().savingRoles.includes(id)) return false;
    set((state) => ({ savingRoles: [...state.savingRoles, id] }));
    try {
      const updated = await send('patch', ROUTES.members.byId, {
        params: { path: { id } },
        body: { role },
      });
      set((state) => ({
        members: state.members.map((member) => (member.id === id ? updated : member)),
      }));
      return true;
    } catch (error) {
      toast.error("Couldn't change the role", {
        description: error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
      });
      if (!(error instanceof ApiError)) console.error(error);
      return false;
    } finally {
      set((state) => ({ savingRoles: state.savingRoles.filter((saving) => saving !== id) }));
    }
  },

  forgetMember: (id) =>
    set((state) =>
      state.members.some((member) => member.id === id) ||
      state.invitations.some((invitation) => invitation.id === id)
        ? {
            members: state.members.filter((member) => member.id !== id),
            invitations: state.invitations.filter((invitation) => invitation.id !== id),
          }
        : state,
    ),

  renewInviteLink: async (invitation) => {
    if (get().savingRoles.includes(invitation.id)) return false;
    set((state) => ({ savingRoles: [...state.savingRoles, invitation.id] }));
    try {
      const { token, invitation: renewed } = await send('post', ROUTES.invitations.link, {
        params: { path: { id: invitation.id } },
      });
      set((state) => ({
        invitations: state.invitations.map((item) => (item.id === renewed.id ? renewed : item)),
      }));
      await copyLink(inviteUrl(token), `New invite link for ${invitation.email} copied`);
      return true;
    } catch (error) {
      toast.error("Couldn't make a new link", {
        description: error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
      });
      if (!(error instanceof ApiError)) console.error(error);
      return false;
    } finally {
      set((state) => ({
        savingRoles: state.savingRoles.filter((saving) => saving !== invitation.id),
      }));
    }
  },

  cancelInvitation: async (invitation) => {
    if (get().savingRoles.includes(invitation.id)) return false;
    set((state) => ({ savingRoles: [...state.savingRoles, invitation.id] }));
    try {
      await send('delete', ROUTES.invitations.byId, { params: { path: { id: invitation.id } } });
      get().forgetMember(invitation.id);
      toast.success('Invitation cancelled', { description: invitation.email });
      return true;
    } catch (error) {
      toast.error("Couldn't cancel the invitation", {
        description: error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
      });
      if (!(error instanceof ApiError)) console.error(error);
      return false;
    } finally {
      set((state) => ({
        savingRoles: state.savingRoles.filter((saving) => saving !== invitation.id),
      }));
    }
  },

  inviteMember: async (project, email) => {
    try {
      const result = await send('post', ROUTES.projects.invitations, {
        params: { path: { id: project.id } },
        body: { email, role: 'editor' },
      });
      if (result.member) {
        toast.success('Invitation sent', {
          description: `${result.member.name} can now edit “${project.name}”.`,
        });
      }
      // This tab isn't told of its own change (live-sync): load the list here if it is shown.
      if (get().membersOf === project.id) void get().fetchMembers(project.id);
      return { result };
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      return { refused: error instanceof ApiError ? error.message : "Couldn't invite them." };
    }
  },

  previewInvite: async (token) => {
    try {
      return {
        state: 'ready',
        preview: await send('post', ROUTES.invites.preview, { body: { token } }),
      };
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      if (error instanceof ApiError && error.status === 404) {
        return { state: 'gone', message: error.message };
      }
      return {
        state: 'failed',
        message:
          error instanceof ApiError ? error.message : "Couldn't open the invite link. Try again.",
      };
    }
  },

  acceptInvite: async (token) => {
    try {
      const { projectId, alreadyMember } = await send('post', ROUTES.invites.accept, {
        body: { token },
      });
      if (alreadyMember) {
        toast.info('You are already in this project', {
          description: 'The link was left for the person it is for.',
        });
      }
      // Its project in the list before the board opens on it; if the list can't be loaded now,
      // the board opens without it (it shows the list it gets) rather than "not found".
      const listed = await get().loadProjectsNow();
      return { projectId, listed };
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      return { refused: error instanceof ApiError ? error.message : "Couldn't join. Try again." };
    }
  },

  removeMember: async (member) => {
    if (get().savingRoles.includes(member.id)) return false;
    const leaving = member.userId === get().user?.id;
    const project = get().projects.find((candidate) => candidate.id === member.projectId);
    set((state) => ({ savingRoles: [...state.savingRoles, member.id] }));
    try {
      if (leaving) leftHere.add(member.projectId);
      await send('delete', ROUTES.members.byId, { params: { path: { id: member.id } } });
      if (leaving) {
        await get().loadProjectsNow();
        toast.success('You left the project', {
          description: project ? `“${project.name}” is no longer in your list.` : undefined,
        });
      } else {
        set((state) => ({ members: state.members.filter((other) => other.id !== member.id) }));
        toast.success(`${member.name} was removed`);
      }
      return true;
    } catch (error) {
      if (leaving) leftHere.delete(member.projectId);
      toast.error(leaving ? "Couldn't leave the project" : "Couldn't remove them", {
        description: error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
      });
      if (!(error instanceof ApiError)) console.error(error);
      return false;
    } finally {
      set((state) => ({
        savingRoles: state.savingRoles.filter((saving) => saving !== member.id),
      }));
    }
  },
});
