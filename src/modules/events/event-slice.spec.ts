import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectEvent } from '../../shared/api/types';
import { toast } from '../../shared/store/toast-store';
import { eventsApi, resetApiMocks } from '../../shared/test/api-mocks';
import type { useAppStore } from '../../shared/store/app-store';

// No two events share a day (backend #84): what the server did with the dates is on screen at once
// and said in a message (#106).

vi.mock('../../shared/api', async () => (await import('../../shared/test/api-mocks')).apiModule);

const PROJECT = 'p1';
const ev = (id: string, startDate: string, endDate: string, version = 1): ProjectEvent =>
  ({
    id,
    name: id,
    color: '#2a78d6',
    startDate,
    endDate,
    projectId: PROJECT,
    version,
    createdAt: `2026-01-01T00:00:0${id.length}Z`,
  }) as ProjectEvent;

let store: typeof useAppStore;
const info = vi.spyOn(toast, 'info');
/** The events on screen, as "name start..end". */
const shown = () =>
  store.getState().events.map((event) => `${event.name} ${event.startDate}..${event.endDate}`);

beforeAll(async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  store = (await import('../../shared/store/app-store')).useAppStore;
});

beforeEach(() => {
  resetApiMocks();
  info.mockClear();
  store.setState(store.getInitialState(), true);
  store.setState({ eventsProjectId: PROJECT, events: [ev('Launch', '2026-10-10', '2026-10-20')] });
});

describe('creating an event', () => {
  const input = (startDate: string, endDate: string) => ({
    projectId: PROJECT,
    name: 'Review',
    color: '#2a78d6',
    startDate,
    endDate,
  });

  it('on taken days: shows it on the days it got, and says where', async () => {
    eventsApi.createEvent!.mockResolvedValue({ ...ev('Review', '2026-10-21', '2026-10-24') });
    await expect(store.getState().createEvent(input('2026-10-15', '2026-10-18'))).resolves.toBe(
      true,
    );
    expect(shown()).toEqual(['Launch 2026-10-10..2026-10-20', 'Review 2026-10-21..2026-10-24']);
    // Intl puts thin spaces around the dash of a range.
    expect(String(info.mock.calls[0]?.[0]).replace(/\s/g, ' ')).toBe(
      'Placed Oct 21 – 24, after “Launch”',
    );
  });

  it('on free days: no message', async () => {
    eventsApi.createEvent!.mockResolvedValue({ ...ev('Review', '2026-10-25', '2026-10-26') });
    await store.getState().createEvent(input('2026-10-25', '2026-10-26'));
    expect(shown()).toEqual(['Launch 2026-10-10..2026-10-20', 'Review 2026-10-25..2026-10-26']);
    expect(info).not.toHaveBeenCalled();
  });
});

describe('moving or resizing an event', () => {
  beforeEach(() => {
    store.setState({
      events: [
        ev('E', '2026-10-01', '2026-10-03'),
        ev('D', '2026-10-10', '2026-10-14'),
        ev('F', '2026-10-16', '2026-10-17'),
        ev('H', '2026-11-20', '2026-11-21'),
      ],
    });
  });

  it('moves the events it pushed at once (from the answer), and says how many', async () => {
    eventsApi.updateEvent!.mockResolvedValue({
      ...ev('E', '2026-10-08', '2026-10-12', 2),
      changes: {
        events: {
          upsert: [
            ev('E', '2026-10-08', '2026-10-12', 2),
            ev('D', '2026-10-13', '2026-10-17', 2),
            ev('F', '2026-10-18', '2026-10-19', 2),
          ],
          delete: [],
        },
      },
    });
    await expect(
      store.getState().updateEvent('E', { startDate: '2026-10-08', endDate: '2026-10-12' }),
    ).resolves.toBe(true);
    expect(shown()).toEqual([
      'E 2026-10-08..2026-10-12',
      'D 2026-10-13..2026-10-17',
      'F 2026-10-18..2026-10-19',
      'H 2026-11-20..2026-11-21',
    ]);
    expect(info).toHaveBeenCalledWith('2 events moved later');
  });

  it('pushing nothing: no message', async () => {
    eventsApi.updateEvent!.mockResolvedValue({
      ...ev('E', '2026-10-04', '2026-10-05', 2),
      changes: { events: { upsert: [ev('E', '2026-10-04', '2026-10-05', 2)], delete: [] } },
    });
    await store.getState().updateEvent('E', { startDate: '2026-10-04', endDate: '2026-10-05' });
    expect(shown()[0]).toBe('E 2026-10-04..2026-10-05');
    expect(info).not.toHaveBeenCalled();
  });
});
