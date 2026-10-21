import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { membersApi } from '../../shared/test/api-mocks';
import type { useAppStore } from '../../shared/store/app-store';

// Members lists that land out of order: the newest load's answer stays on screen.

const pending: ((value: unknown) => void)[] = [];
const answer = async (index: number, value: unknown) => {
  pending[index]!(value);
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

vi.mock('../../shared/api', async () => (await import('../../shared/test/api-mocks')).apiModule);

const member = (name: string) => ({ id: name, userId: name, name, role: 'editor' });

let store: typeof useAppStore;

beforeAll(async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  store = (await import('../../shared/store/app-store')).useAppStore;
});

beforeEach(() => {
  pending.length = 0;
  membersApi.listMembers.mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
  membersApi.listInvitations.mockResolvedValue([]);
  store.setState(store.getInitialState(), true);
});

const names = () => store.getState().members.map((m) => m.name);

describe('members list answers that land out of order', () => {
  it('two loads of the same project (after an invite, say): the older answer, landing last, is dropped', async () => {
    store.setState({ selectedProjectId: 'A' });
    void store.getState().fetchMembers('A');
    void store.getState().fetchMembers('A');
    await answer(1, [member('Ann'), member('Bob, just invited')]);
    await answer(0, [member('Ann')]);

    expect(names()).toEqual(['Ann', 'Bob, just invited']);
  });

  it('A → B → A: the first answer for A, landing last, does not replace the newer one', async () => {
    store.setState({ selectedProjectId: 'A' });
    void store.getState().fetchMembers('A');
    store.setState({ selectedProjectId: 'B' });
    void store.getState().fetchMembers('B');
    store.setState({ selectedProjectId: 'A' });
    void store.getState().fetchMembers('A');
    await answer(2, [member('new A')]);
    await answer(0, [member('old A')]);
    await answer(1, [member('B')]);

    expect(names()).toEqual(['new A']);
  });
});
