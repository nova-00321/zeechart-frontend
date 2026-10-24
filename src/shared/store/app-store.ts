import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
// The store puts the features' slices together, so it imports the slice files themselves: going
// through a feature's index.ts would also load its components, which import the store (a cycle).
import { createChartViewSlice, type ChartViewSlice } from '../../modules/chart/chart-view-slice';
import {
  createDependencySlice,
  type DependencySlice,
} from '../../modules/dependencies/dependency-slice';
import { createEventSlice, type EventSlice } from '../../modules/events/event-slice';
import { createMemberSlice, type MemberSlice } from '../../modules/members/member-slice';
import { createProjectSlice, type ProjectSlice } from '../../modules/projects/project-slice';
import { createTaskSlice, type TaskSlice } from '../../modules/tasks/task-slice';
import { createAuthSlice, type AuthSlice } from '../../modules/auth/auth-slice';
import { createLiveSyncSlice, type LiveSyncSlice } from '../../modules/live-sync/live-sync-slice';
import { createRevisionsSlice, type RevisionsSlice } from '../../modules/revisions/revisions-slice';

type AppState = AuthSlice &
  ProjectSlice &
  TaskSlice &
  DependencySlice &
  ChartViewSlice &
  EventSlice &
  MemberSlice &
  LiveSyncSlice &
  RevisionsSlice;

export const useAppStore = create<AppState>()(
  devtools((...a) => ({
    ...createAuthSlice(...a),
    ...createProjectSlice(...a),
    ...createTaskSlice(...a),
    ...createDependencySlice(...a),
    ...createChartViewSlice(...a),
    ...createEventSlice(...a),
    ...createMemberSlice(...a),
    ...createLiveSyncSlice(...a),
    ...createRevisionsSlice(...a),
  })),
);

const selectedOf = (state: AppState) =>
  state.projects.find((project) => project.id === state.selectedProjectId);

/** Whether the selected project is archived: read-only for everyone until an owner reopens it. */
export const projectArchived = (state: AppState) => selectedOf(state)?.archived === true;

/** Whether you may change the selected project (a viewer only looks; an archived one is frozen). */
export const canEditProject = (state: AppState) => {
  const project = selectedOf(state);
  return project?.role !== 'viewer' && project?.archived !== true;
};

/** The chart takes no edits: locked by the toolbar's lock, or the project is only yours to view. */
export const editLocked = (state: AppState) => state.chartLocked || !canEditProject(state);
