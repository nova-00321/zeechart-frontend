import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { createChartViewSlice, type ChartViewSlice } from './chart-view-slice';
import { createProjectSlice, type ProjectSlice } from './project-slice';
import { createTaskSlice, type TaskSlice } from './task-slice';
import { createAuthSlice, type AuthSlice } from './auth-store';

type AppState = AuthSlice & ProjectSlice & TaskSlice & ChartViewSlice;

export const useAppStore = create<AppState>()(
  devtools((...a) => ({
    ...createAuthSlice(...a),
    ...createProjectSlice(...a),
    ...createTaskSlice(...a),
    ...createChartViewSlice(...a),
  })),
);
