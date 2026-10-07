import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { createProjectSlice, type ProjectSlice } from './project-slice';
import { createAuthSlice, type AuthSlice } from './auth-store';

type AppState = AuthSlice & ProjectSlice;

export const useAppStore = create<AppState>()(
  devtools((...a) => ({
    ...createAuthSlice(...a),
    ...createProjectSlice(...a),
  })),
);
