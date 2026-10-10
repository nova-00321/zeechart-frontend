import type { StateCreator } from 'zustand';
import { ApiError } from '../../api/errors';
import * as membersApi from '../../api/members';
import type { Member, MemberRole } from '../../api/types';
import { toast } from '../../store/toast-store';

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
}

export const createMemberSlice: StateCreator<MemberSlice> = (set, get) => ({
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
});
