import { create, type StateCreator } from 'zustand';
import { devtools } from 'zustand/middleware';

interface User {
  id: string;
  name: string;
  email: string;
  // Add other user properties as needed
}
interface AuthSlice {
  user: User | null;
  signIn: (user: User) => void;
  signOut: () => void;
}

type AppState = AuthSlice;

const createAuthSlice: StateCreator<AuthSlice> = (set) => ({
  user: null,
  signIn: (user: User) => set({ user }),
  signOut: () => set({ user: null }),
});

export const useAppStore = create<AppState>()(
  devtools((...a) => ({
    ...createAuthSlice(...a),
  })),
);
