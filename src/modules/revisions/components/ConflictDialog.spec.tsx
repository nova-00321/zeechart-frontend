// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type * as RowVersions from '../../../shared/api/core/row-versions';
import type { send as Send } from '../../../shared/api';
import { ROUTES } from '../../../shared/api/routes';
import type { useToastStore } from '../../../shared/store/toast-store';
import type ConflictDialogType from './ConflictDialog';
import { answerRequests, json, type Sent } from '../../../shared/test/helpers';

// The conflict dialog (backend #21), on screen: a save refused because someone else changed the
// same thing asks the user to keep their change or put theirs over it ("Use mine").

const TASK = '0b1f1d6e-3c1a-4e0a-9d8b-5a5f6f7c8d90';
const OTHER = '1c2f2e7f-4d2b-4f1b-8e9c-6b6a7a8d9ea1';
const refused = (id: string, who: string) =>
  json(
    {
      statusCode: 409,
      message: `${who} changed the name meanwhile. Your change wasn't saved`,
      details: {
        conflict: true,
        fields: ['name'],
        changedBy: { id: who, name: who },
        current: { id, name: `${who}’s name` },
        version: 5,
      },
    },
    409,
  );

let respond: (sent: Sent) => Response;
let sent: Sent[];
let send: typeof Send;
let versions: typeof RowVersions;
let toasts: typeof useToastStore;
let ConflictDialog: typeof ConflictDialogType;

beforeAll(async () => {
  sent = answerRequests((request) => respond(request));
  ({ send } = await import('../../../shared/api'));
  versions = await import('../../../shared/api/core/row-versions');
  toasts = (await import('../../../shared/store/toast-store')).useToastStore;
  ConflictDialog = (await import('./ConflictDialog')).default;
});

beforeEach(() => {
  sent.length = 0;
  versions.forgetVersions();
  toasts.setState({ toasts: [] });
  // Saves are refused; the board's reloads get empty lists.
  respond = (request) => {
    if (request.method === 'GET') return json([]);
    return refused(
      request.path.includes(OTHER) ? OTHER : TASK,
      request.path.includes(OTHER) ? 'Ann' : 'Bob',
    );
  };
});

/** A save of `id` that the server refuses: the dialog hears of it. */
const refusedSave = (id = TASK) =>
  send('patch', ROUTES.tasks.byId, { params: { path: { id } }, body: { name: 'Mine' } }).catch(
    () => undefined,
  );
const patches = () => sent.filter((request) => request.method === 'PATCH');

describe('ConflictDialog', () => {
  it('says who changed it, with what the server said', async () => {
    render(<ConflictDialog />);
    await refusedSave();

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveProperty('textContent');
    expect(screen.getByRole('heading', { name: 'Bob changed it meanwhile' })).toBeTruthy();
    expect(dialog.textContent).toContain(
      "Bob changed the name meanwhile. Your change wasn't saved",
    );
  });

  it('"Use mine" sends the same save again over their version, and closes', async () => {
    const user = userEvent.setup();
    render(<ConflictDialog />);
    await refusedSave();
    await screen.findByRole('dialog');
    respond = (request) => (request.method === 'GET' ? json([]) : json({ id: TASK, version: 6 }));

    await user.click(screen.getByRole('button', { name: 'Use mine' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(patches().map((request) => [request.ifMatch, request.body])).toEqual([
      [null, { name: 'Mine' }],
      ['5', { name: 'Mine' }],
    ]);
  });

  it('"Keep theirs" closes without saving again', async () => {
    const user = userEvent.setup();
    render(<ConflictDialog />);
    await refusedSave();
    await screen.findByRole('dialog');

    await user.click(screen.getByRole('button', { name: 'Keep theirs' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(patches()).toHaveLength(1);
  });

  it('asks about each refused save in turn', async () => {
    const user = userEvent.setup();
    render(<ConflictDialog />);
    await refusedSave(TASK);
    await refusedSave(OTHER);

    expect(await screen.findByRole('heading', { name: 'Bob changed it meanwhile' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Keep theirs' }));
    expect(await screen.findByRole('heading', { name: 'Ann changed it meanwhile' })).toBeTruthy();
  });

  it('leaving the board drops the ones not answered (#71: the queue is in the store now)', async () => {
    const { unmount } = render(<ConflictDialog />);
    await refusedSave();
    await screen.findByRole('dialog');
    unmount();

    render(<ConflictDialog />);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('changed again before "Use mine" got there: asks again, with who changed it this time (#73)', async () => {
    const user = userEvent.setup();
    render(<ConflictDialog />);
    await refusedSave();
    await screen.findByRole('heading', { name: 'Bob changed it meanwhile' });
    // Cy changes it while the dialog is open: "Use mine" is refused in turn.
    respond = (request) => (request.method === 'GET' ? json([]) : refused(TASK, 'Cy'));

    await user.click(screen.getByRole('button', { name: 'Use mine' }));

    expect(await screen.findByRole('heading', { name: 'Cy changed it meanwhile' })).toBeTruthy();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    // The dialog says it: no toast besides.
    expect(toasts.getState().toasts.map((toast) => toast.title)).not.toContain(
      "Couldn't save your change",
    );
    // Sent again over Bob's version; a second "Use mine" would go over Cy's.
    expect(patches().map((request) => request.ifMatch)).toEqual([null, '5']);
  });

  it('says so when "Use mine" could not be saved (the task is gone)', async () => {
    const user = userEvent.setup();
    render(<ConflictDialog />);
    await refusedSave();
    await screen.findByRole('dialog');
    respond = (request) =>
      request.method === 'GET'
        ? json([])
        : json({ statusCode: 404, message: 'Task not found' }, 404);

    await user.click(screen.getByRole('button', { name: 'Use mine' }));

    await waitFor(() =>
      expect(toasts.getState().toasts.map((toast) => toast.title)).toContain(
        "Couldn't save your change",
      ),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
