import type { StateCreator } from 'zustand';

/** One tab that has the project open (the server's presence list). */
export interface LiveMember {
  id: string;
  userId: string;
  name: string;
}

// Live sync's own state (#70): it used to sit in the chart's view slice, which made live-sync reach
// into the chart for it. The chart toolbar's Share switch and the members panel read it from the
// store.
export interface LiveSyncSlice {
  /**
   * The toolbar's Share switch: on, this tab shows others' changes as they happen (live-sync.ts).
   * Off, it disconnects and stays as it is until switched on again, then catches up once. Others
   * still see this tab's saves either way.
   */
  liveSharing: boolean;
  /**
   * Who has the selected project open right now (live-sync.ts): one entry per tab (its client id,
   * and who is signed in there), in the order they came, this tab included. Empty while not
   * sharing or not connected.
   */
  liveMembers: LiveMember[];
  setLiveSharing: (on: boolean) => void;
  setLiveMembers: (members: LiveMember[]) => void;
}

export const createLiveSyncSlice: StateCreator<LiveSyncSlice> = (set) => ({
  liveSharing: true,
  liveMembers: [],
  setLiveSharing: (liveSharing) => set({ liveSharing }),
  setLiveMembers: (liveMembers) => set({ liveMembers }),
});
