import type { Project } from '../../../shared/api/types';

interface SharingState {
  liveSharing: boolean;
  projects: Pick<Project, 'id' | 'role'>[];
  selectedProjectId: string | null;
}

/** Whether the project on screen is one you own (the Share switch is theirs only). */
export const ownsSelected = (state: Pick<SharingState, 'projects' | 'selectedProjectId'>) =>
  state.projects.some(
    (project) => project.id === state.selectedProjectId && project.role === 'owner',
  );

/**
 * Whether this tab follows others' changes live. An owner chooses (the Share switch); someone
 * invited to the project always does: the switch isn't theirs.
 */
export const sharingOn = (state: SharingState) =>
  state.liveSharing || (state.selectedProjectId !== null && !ownsSelected(state));
