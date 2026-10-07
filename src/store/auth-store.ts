import { type StateCreator } from 'zustand';

interface User {
  id: string;
  name: string;
  email: string;
  // Add other user properties as needed
}

export interface AuthSlice {
  user: User | null;
  signIn: (user: User) => void;
  signOut: () => void;
}

export const createAuthSlice: StateCreator<AuthSlice> = (set) => ({
  user: null,
  signIn: (user: User) => set({ user }),
  signOut: () => set({ user: null }),
});
