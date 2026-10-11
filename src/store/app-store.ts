import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
// The store puts the features' slices together, so it imports the slice files themselves: going
// through a feature's index.ts would also load its components, which import the store (a cycle).
import { createChartViewSlice, type ChartViewSlice } from '../features/chart/chart-view-slice';
import {
  createDependencySlice,
  type DependencySlice,
} from '../features/dependencies/dependency-slice';
import { createEventSlice, type EventSlice } from '../features/events/event-slice';
import { createMemberSlice, type MemberSlice } from '../features/members/member-slice';
import { createProjectSlice, type ProjectSlice } from '../features/projects/project-slice';
import { createTaskSlice, type TaskSlice } from '../features/tasks/task-slice';
import { createAuthSlice, type AuthSlice } from '../features/auth/auth-store';

type AppState = AuthSlice &
  ProjectSlice &
  TaskSlice &
  DependencySlice &
  ChartViewSlice &
  EventSlice &
  MemberSlice;

export const useAppStore = create<AppState>()(
  devtools((...a) => ({
    ...createAuthSlice(...a),
    ...createProjectSlice(...a),
    ...createTaskSlice(...a),
    ...createDependencySlice(...a),
    ...createChartViewSlice(...a),
    ...createEventSlice(...a),
    ...createMemberSlice(...a),
  })),
);

/** Whether you may change the selected project (a viewer only looks). */
export const canEditProject = (state: AppState) =>
  state.projects.find((project) => project.id === state.selectedProjectId)?.role !== 'viewer';

/** The chart takes no edits: locked by the toolbar's lock, or the project is only yours to view. */
export const editLocked = (state: AppState) => state.chartLocked || !canEditProject(state);
