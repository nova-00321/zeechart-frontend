import type { StateCreator } from 'zustand';
import { ApiError } from '../../api/errors';
import * as membersApi from '../../api/members';
import type { Member, MemberRole } from '../../api/types';
import { toast } from '../../store/toast-store';
import type { AuthSlice } from '../auth/auth-store';
import type { ProjectSlice } from '../projects/project-slice';

export interface MemberSlice {
  /** The members of `membersOf` (the project they were loaded for), in the order they joined. */
  members: Member[];
  membersOf: string | null;
  /** Ids of members whose role is being saved. */
  savingRoles: string[];
  /**
   * Load the members of a project, quietly (no loading state): when its panel opens, and when the
   * live connection says they changed. Resolves false when it failed or the answer is stale.
   */
  fetchMembers: (projectId: string) => Promise<boolean>;
  /** Give a member another role (owners only). Resolves true on success. */
  changeMemberRole: (id: string, role: MemberRole) => Promise<boolean>;
  /**
   * Take a member out of the project (owners), or, for your own row, leave it (anyone). Leaving
   * drops the project from your list. Resolves true on success.
   */
  removeMember: (member: Member) => Promise<boolean>;
  /** Take a member off the list now (the live connection says they left or were removed). */
  forgetMember: (id: string) => void;
}

/** Projects you left from this tab: live-sync does not say "an owner removed you" for them. */
export const leftHere = new Set<string>();

export const createMemberSlice: StateCreator<
  MemberSlice & ProjectSlice & AuthSlice,
  [],
  [],
  MemberSlice
> = (set, get) => ({
  members: [],
  membersOf: null,
  savingRoles: [],

  fetchMembers: async (projectId) => {
    try {
      const members = await membersApi.listMembers(projectId);
      set({ members, membersOf: projectId });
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
      const updated = await membersApi.changeRole(id, role);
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
      state.members.some((member) => member.id === id)
        ? { members: state.members.filter((member) => member.id !== id) }
        : state,
    ),

  removeMember: async (member) => {
    if (get().savingRoles.includes(member.id)) return false;
    const leaving = member.userId === get().user?.id;
    const project = get().projects.find((candidate) => candidate.id === member.projectId);
    set((state) => ({ savingRoles: [...state.savingRoles, member.id] }));
    try {
      if (leaving) leftHere.add(member.projectId);
      await membersApi.removeMember(member.id);
      if (leaving) {
        await get().refreshProjects();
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
