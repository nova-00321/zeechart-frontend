import { describe, expect, it } from 'vitest';
import { createChartViewSlice } from '../chart/chart-view-slice';
import { createLiveSyncSlice, type LiveSyncSlice } from './live-sync-slice';

// #70: who is online and the "Live sharing" switch belong to live-sync, not to the chart's view.

const sliceWithState = () => {
  let state = {} as LiveSyncSlice;
  const set = (partial: Partial<LiveSyncSlice>) => (state = { ...state, ...partial });
  const get = () => state;
  state = createLiveSyncSlice(set as never, get, {} as never);
  return { get };
};

describe('live-sync slice', () => {
  it('starts with sharing on and nobody online', () => {
    const { get } = sliceWithState();
    expect(get().liveSharing).toBe(true);
    expect(get().liveMembers).toEqual([]);
  });

  it('holds who is online and the sharing switch', () => {
    const { get } = sliceWithState();
    const member = { id: 'm1', userId: 'u1', name: 'Someone else' };
    get().setLiveMembers([member]);
    get().setLiveSharing(false);
    expect(get().liveMembers).toEqual([member]);
    expect(get().liveSharing).toBe(false);
  });

  it('the chart view slice no longer holds them', () => {
    const chart = createChartViewSlice(
      () => undefined,
      () => ({}) as never,
      {} as never,
    );
    expect(chart).not.toHaveProperty('liveMembers');
    expect(chart).not.toHaveProperty('liveSharing');
    expect(chart).not.toHaveProperty('setLiveMembers');
  });
});
