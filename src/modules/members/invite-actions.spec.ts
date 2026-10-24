import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/api/core/errors';
import type { useAppStore } from '../../shared/store/app-store';
import type { useToastStore } from '../../shared/store/toast-store';
import { membersApi } from '../../shared/test/api-mocks';
import { memoryStorage } from '../../shared/test/helpers';

// Inviting, and opening or using an invite link, through the members slice (#71): what the
// invite dialog and the invite link page now call instead of the API.

const api = membersApi;
vi.mock('../../shared/api', async () => (await import('../../shared/test/api-mocks')).apiModule);

let store: typeof useAppStore;
let toasts: typeof useToastStore;
const loadProjectsNow = vi.fn(async () => true);

beforeAll(async () => {
  vi.stubGlobal('localStorage', memoryStorage());
  store = (await import('../../shared/store/app-store')).useAppStore;
  toasts = (await import('../../shared/store/toast-store')).useToastStore;
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.listMembers.mockResolvedValue([]);
  api.listInvitations.mockResolvedValue([]);
  loadProjectsNow.mockClear();
  store.setState(store.getInitialState(), true);
  store.setState({ loadProjectsNow, selectedProjectId: 'P' });
  toasts.setState({ toasts: [] });
});

const project = { id: 'P', name: 'Plan' };
const titles = () => toasts.getState().toasts.map((toast) => toast.title);

describe('inviteMember', () => {
  it('someone with an account: added as an editor, said, and the shown list loaded again', async () => {
    store.setState({ membersOf: 'P' });
    api.inviteMember.mockResolvedValueOnce({ status: 'added', member: { name: 'Bea' } });

    const answer = await store.getState().inviteMember(project, 'bea@example.com');

    expect(api.inviteMember).toHaveBeenCalledWith('P', {
      email: 'bea@example.com',
      role: 'editor',
    });
    expect(answer).toEqual({ result: { status: 'added', member: { name: 'Bea' } } });
    expect(titles()).toContain('Invitation sent');
    expect(api.listMembers).toHaveBeenCalledWith('P');
  });

  it('no account yet: the answer carries the link; the list is not loaded when not shown', async () => {
    const invited = { status: 'invited', member: null, invitation: { email: 'x@y.z' }, token: 't' };
    api.inviteMember.mockResolvedValueOnce(invited);

    expect(await store.getState().inviteMember(project, 'x@y.z')).toEqual({ result: invited });
    expect(titles()).toEqual([]);
    expect(api.listMembers).not.toHaveBeenCalled();
  });

  it('refused: the server’s reason, for the form to show', async () => {
    api.inviteMember.mockRejectedValueOnce(new ApiError('Already a member', 409));

    expect(await store.getState().inviteMember(project, 'bea@example.com')).toEqual({
      refused: 'Already a member',
    });
  });
});

describe('previewInvite', () => {
  it('ready, gone (404: nothing to try again) or failed (worth another try)', async () => {
    api.previewInvite.mockResolvedValueOnce({ projectName: 'Plan' });
    expect(await store.getState().previewInvite('t')).toEqual({
      state: 'ready',
      preview: { projectName: 'Plan' },
    });

    api.previewInvite.mockRejectedValueOnce(new ApiError('This link has expired', 404));
    expect(await store.getState().previewInvite('t')).toEqual({
      state: 'gone',
      message: 'This link has expired',
    });

    api.previewInvite.mockRejectedValueOnce(new ApiError('Server down', 503));
    expect(await store.getState().previewInvite('t')).toEqual({
      state: 'failed',
      message: 'Server down',
    });
  });
});

describe('acceptInvite', () => {
  it('joined: your projects loaded before the board opens on it', async () => {
    api.acceptInvite.mockResolvedValueOnce({ projectId: 'P', alreadyMember: false });

    expect(await store.getState().acceptInvite('t')).toEqual({ projectId: 'P', listed: true });
    expect(loadProjectsNow).toHaveBeenCalled();
    expect(titles()).toEqual([]);
  });

  it('already in it: said, and the link is left for the person it is for', async () => {
    api.acceptInvite.mockResolvedValueOnce({ projectId: 'P', alreadyMember: true });

    await store.getState().acceptInvite('t');
    expect(titles()).toContain('You are already in this project');
  });

  it('refused: the reason, and nothing loaded', async () => {
    api.acceptInvite.mockRejectedValueOnce(new ApiError('This link was used', 404));

    expect(await store.getState().acceptInvite('t')).toEqual({ refused: 'This link was used' });
    expect(loadProjectsNow).not.toHaveBeenCalled();
  });
});
