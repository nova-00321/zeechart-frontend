import { io } from 'socket.io-client';
import { CLIENT_ID, onSaveDone, savesInFlight } from '../../../shared/api/core/client';
import { rememberChanges } from '../../../shared/api/core/row-versions';
import { currentSession, getToken } from '../../../shared/api/core/session';
import type { RowChanges } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import { toast } from '../../../shared/store/toast-store';
import { leftHere } from '../../members';
import { deletedHere } from '../../projects';
import { anchorAt, type CursorAnchor } from './cursor-anchors';
import { CURSOR_AREA, liveCursors, type LiveCursor } from './live-cursors';
import type { LiveMember } from '../live-sync-slice';
import { sharingOn } from './sharing';

// Live project sync: when someone else saves a change to the project on screen, the server says so
// over socket.io (backend docs/realtime.md). The message carries the rows the change wrote (backend
// #75), which are put into the store; when it doesn't (a restore, a change of too many rows, a
// failure), this tab loads what changed again through the store's usual loaders.
//
// It must never get in the way of what this tab is doing. A reload landing mid-drag would make a
// bar or row jump, and one that answers with what was there before this tab's own save would undo
// it on screen for a moment. So reloads wait while a pointer is held down (any drag: bars, edges,
// rows, events, links, panning) and while a save of this tab is out; the store also drops a reload
// a save overtook (unlessSaving), and it is tried again. Several messages close together make one
// reload of each kind. Invisible when it works: no spinner, no toast (except for a project that
// someone else deleted, or that you were removed from, while it was open).
//
// The socket signs in with the same token as the API, and only a member of a project may follow
// it. It also hears about your own memberships in any project (invited, role changed, removed):
// those reload the project list, which carries your role and your invitations.

type Entity =
  'project' | 'task' | 'dependency' | 'event' | 'member' | 'invitation' | 'revision' | 'version';
interface ChangeMessage {
  projectId: string;
  entity: Entity;
  action: 'create' | 'update' | 'delete' | 'resync';
  id?: string;
  /** The rows the change wrote (backend #75); absent: load again. */
  changes?: RowChanges;
}

/** Who has a project open: one entry per tab (and who is signed in there), in the order they came. */
interface PresenceMessage {
  projectId: string;
  members: LiveMember[];
}

type Reload = 'tasks' | 'events' | 'projects' | 'members';
// Tasks and links load together: a link change can move tasks, and the reverse.
const RELOADS: Record<Entity, Reload[]> = {
  task: ['tasks'],
  dependency: ['tasks'],
  event: ['events'],
  project: ['projects'],
  // Your role in it, or whether it is yours at all (and the invitations); and its members list.
  member: ['projects', 'members'],
  // Someone invited, a link renewed or taken up, an invitation cancelled: the members panel.
  invitation: ['members'],
  // Something was restored from the history: a task, an event or the project itself.
  revision: ['tasks', 'events', 'projects'],
  // A version was saved, starred or restored (a restore changes the whole project).
  version: ['tasks', 'events', 'projects'],
};
const EVERYTHING: Reload[] = ['tasks', 'events', 'projects', 'members'];

/** This tab's pointer is sent at most this often (the server takes one every 30 ms at most). */
const CURSOR_MS = 50;

/** Where someone else in the project points (see backend docs/realtime.md). */
type CursorMessage = Omit<LiveCursor, 'x' | 'y' | 'at'> & {
  at?: CursorAnchor;
  projectId: string;
  x: number | null;
  y: number | null;
};

/** Messages within this many milliseconds share one reload. */
const QUIET_MS = 150;
/** A reload dropped as out of date (see above) is tried again after this long. */
const RETRY_MS = 400;
/** Reloads that keep failing (the server is down) wait longer each time, up to this. */
const RETRY_MAX_MS = 30_000;
/** A refused connection, or a join that didn't take, is tried again after this, then longer. */
const RECONNECT_MS = 2_000;
/**
 * Someone who closed the project is said to have left only if they are not back within this long:
 * a reload, or a dropped connection, is not leaving.
 */
const LEFT_MS = 3000;

/** Connects and follows the selected project. Returns the function that stops it all. */
/** Told when someone else changed the project on screen (anything that adds to its history). */
const projectChanged = new Set<(projectId: string) => void>();
export function onProjectChanged(listener: (projectId: string) => void): () => void {
  projectChanged.add(listener);
  return () => projectChanged.delete(listener);
}

export function startLiveSync(): () => void {
  // Connected only while the toolbar's Share switch is on (see below).
  const socket = io(import.meta.env.VITE_API_BASE_URL, {
    // Read at each connect, so a reconnect uses the token of now.
    auth: (send) => send({ token: getToken(), clientId: CLIENT_ID }),
    autoConnect: false,
  });
  const pending = new Set<Reload>();
  // Rows messages carried (backend #75), in the order they came, waiting like the reloads do.
  const pendingRows: { projectId: string; changes: RowChanges }[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pressed = false;
  let running = false;
  // Reload rounds that failed in a row (not just out of date): each waits longer.
  let failures = 0;
  let rejoinTimer: ReturnType<typeof setTimeout> | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  let reconnects = 0;
  let rejoins = 0;
  // The board is gone (signed out, or another page): nothing may connect again after that.
  let stopped = false;
  /** Connect, unless stopped, or there is no sign-in to connect with. */
  const connect = () => {
    if (!stopped && getToken() && !socket.connected) socket.connect();
  };
  // Whether changes may have been missed: after a dropped connection, or while Share was off
  // (from the start too). The next connect catches up once.
  let missed = false;
  // Projects already announced as deleted: their disappearing needs no second notice.
  const announced = new Set<string>();

  const selected = () => useAppStore.getState().selectedProjectId;
  const sharing = () => sharingOn(useAppStore.getState());

  // --- Someone left ------------------------------------------------------------------------------
  // People (not tabs) who had the project open and are gone from it: told after LEFT_MS unless back.
  const leaving = new Map<string, ReturnType<typeof setTimeout>>();
  const forgetLeaving = () => {
    leaving.forEach((wait) => clearTimeout(wait));
    leaving.clear();
  };
  const watchLeaving = (before: LiveMember[], now: LiveMember[]) => {
    const me = useAppStore.getState().user?.id;
    const here = new Set(now.map((member) => member.userId));
    here.forEach((userId) => {
      clearTimeout(leaving.get(userId));
      leaving.delete(userId);
    });
    for (const { userId, name } of before) {
      if (userId === me || here.has(userId) || leaving.has(userId)) continue;
      const projectId = selected();
      leaving.set(
        userId,
        setTimeout(() => {
          leaving.delete(userId);
          if (selected() === projectId)
            toast.info(`${name} left`, { description: 'They closed this project.' });
        }, LEFT_MS),
      );
    }
  };

  // --- The room of the project on screen -------------------------------------------------------
  // Only while connected: socket.io would keep the message and send it on reconnect, out of date
  // by then. Every connect joins the project on screen anyway.
  const join = (projectId: string | null) => {
    if (!socket.connected) return;
    if (!projectId) {
      socket.emit('leave');
      return;
    }
    socket
      .timeout(5000)
      .emit(
        'join',
        { projectId },
        (error: Error | null, answer?: { ok: boolean; error?: string }) => {
          // Another project was opened meanwhile (two joins can finish out of order): join the one
          // on screen again, so the tab is in its room and no other.
          if (selected() !== projectId) {
            join(selected());
            return;
          }
          if (error || !answer?.ok) {
            // Not fatal: the board still works. Tried again in a moment (a refusal may have been a
            // passing one), as long as the same project is on screen.
            console.warn('Live sync: could not join', projectId, error ?? answer);
            clearTimeout(rejoinTimer);
            rejoinTimer = setTimeout(
              () => {
                if (!stopped && selected() === projectId) join(projectId);
              },
              Math.min(RECONNECT_MS * 2 ** rejoins++, RETRY_MAX_MS),
            );
            return;
          }
          rejoins = 0;
        },
      );
  };
  const stopFollowing = useAppStore.subscribe((state, previous) => {
    if (state.selectedProjectId === previous.selectedProjectId) return;
    // What was waiting about the other project's contents goes (the new one loads anyway); a
    // change of your own memberships (projects, members) still counts.
    pending.delete('tasks');
    pending.delete('events');
    pendingRows.length = 0;
    forgetLeaving();
    liveCursors.clear();
    useAppStore.getState().setLiveMembers([]);
    join(state.selectedProjectId);
  });

  socket.on('connect', () => {
    reconnects = 0;
    clearTimeout(reconnectTimer);
    join(selected());
    // Back after a dropped connection, or Share switched on: catch up once on what was missed.
    if (missed) queue(EVERYTHING);
    missed = false;
  });
  // Refused (the token has expired, or is gone): the API's own 401 ends the session.
  // socket.io tries again by itself after a dropped connection, but not after the server refused
  // one (`active` false): then tried here, waiting longer each time. Refused because the session
  // ended: an API call answers 401, which signs out the usual way (see auth/session.ts).
  socket.on('connect_error', (error) => {
    console.warn('Live sync: not connected', error.message);
    if (socket.active) return;
    missed = true;
    if (/session|sign in/i.test(error.message)) void useAppStore.getState().checkSession();
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(
      () => {
        if (sharing()) connect();
      },
      Math.min(RECONNECT_MS * 2 ** reconnects++, RETRY_MAX_MS),
    );
  });
  // A dropped connection (socket.io reconnects by itself), or Share switched off.
  socket.on('disconnect', (reason) => {
    missed = true;
    // Closed by the server (its token ran out): socket.io won't come back by itself. An API call
    // answers 401 if the session is over (which signs out); otherwise connect again.
    if (reason === 'io server disconnect') {
      void useAppStore
        .getState()
        .checkSession()
        .then((holds) => {
          if (holds && sharing()) connect();
        });
    }
    // Not connected: who else is here is not known (and who leaves meanwhile isn't either).
    forgetLeaving();
    liveCursors.clear();
    useAppStore.getState().setLiveMembers([]);
  });

  // Who has the project on screen open (this tab too), each time that changes.
  socket.on('presence', (message: PresenceMessage) => {
    if (message.projectId !== selected()) return;
    const store = useAppStore.getState();
    watchLeaving(store.liveMembers, message.members);
    store.setLiveMembers(message.members);
    // A tab that left has no cursor any more.
    liveCursors.keep(new Set(message.members.map((member) => member.id)));
  });

  // --- The Share switch --------------------------------------------------------------------------
  const share = (on: boolean) => {
    if (on) {
      connect();
      return;
    }
    // Off: nothing more comes in, and what was waiting is dropped; on again catches up.
    clearTimeout(timer);
    pending.clear();
    pendingRows.length = 0;
    missed = true;
    socket.disconnect();
  };
  // The switch, or a project of someone else's on screen (always live: see sharing.ts).
  const stopSharingSwitch = useAppStore.subscribe((state, previous) => {
    const on = sharingOn(state);
    if (on !== sharingOn(previous)) share(on);
  });
  if (sharing()) connect();
  else missed = true;

  socket.on('changed', (message: ChangeMessage) => {
    // A change of members: of the project on screen, or your own in any project (only those reach
    // a tab that doesn't have the project open).
    if (message.entity === 'member' || message.entity === 'invitation') {
      // Someone left or was removed, or an invitation went: gone from the list at once, not only
      // after the reload (which waits for a quiet moment, and a tab in the background may run its
      // timers late).
      if (message.action === 'delete' && message.id)
        useAppStore.getState().forgetMember(message.id);
      return queue(RELOADS[message.entity]);
    }
    // About a project that is no longer on screen (it was switched a moment ago).
    if (message.projectId !== selected()) return;
    if (message.entity === 'project' && message.action === 'delete') {
      announced.add(message.projectId);
      toast.info('This project was deleted', { description: 'Someone else deleted it.' });
    }
    if (message.changes && message.action !== 'resync' && RELOADS[message.entity]) {
      // The rows it wrote (backend #75): put in, instead of loading the project again. They wait
      // for the same quiet moment a reload would (no drag held, no save of this tab out).
      pendingRows.push({ projectId: message.projectId, changes: message.changes });
      schedule(QUIET_MS);
    } else {
      // A kind this version doesn't know yet (a newer server): load everything rather than nothing.
      queue(message.action === 'resync' ? EVERYTHING : (RELOADS[message.entity] ?? EVERYTHING));
    }
    // Every change of the project adds to its history (an open history panel loads it again).
    projectChanged.forEach((listener) => listener(message.projectId));
  });

  // --- Reloading, never in the way --------------------------------------------------------------
  /**
   * The rows messages carried, put in in the order they came. A kind about to be loaded anyway (a
   * message without rows asked for it) is left to that load, which has the newest. Their versions
   * are taken as known only now, when they are shown: a save is made from what was on screen.
   */
  function applyPendingRows() {
    const rows = pendingRows.splice(0);
    const store = useAppStore.getState();
    for (const { projectId, changes } of rows) {
      if (projectId !== selected()) continue;
      const shown: RowChanges = {
        ...(pending.has('tasks')
          ? {}
          : { tasks: changes.tasks, dependencies: changes.dependencies }),
        ...(pending.has('events') ? {} : { events: changes.events }),
        ...(pending.has('projects') ? {} : { project: changes.project }),
      };
      rememberChanges(shown);
      store.applyTaskChanges(projectId, shown);
      store.applyEventChanges(projectId, shown);
      if (shown.project) store.applyProjectFields(shown.project);
    }
  }

  function queue(reloads: Reload[]) {
    reloads.forEach((reload) => pending.add(reload));
    schedule(QUIET_MS);
  }
  function schedule(delay: number) {
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), delay);
  }
  async function flush() {
    // Share was switched off meanwhile: switching it on catches up instead.
    if (!sharing()) {
      pending.clear();
      pendingRows.length = 0;
      return;
    }
    if ((pending.size === 0 && pendingRows.length === 0) || running) return;
    // Waits for the pointer to be let go and for this tab's saves; those call schedule again.
    if (pressed || savesInFlight()) return;
    applyPendingRows();
    if (pending.size === 0) return;
    running = true;
    const store = useAppStore.getState();
    const loaders: Record<Reload, () => Promise<boolean>> = {
      tasks: () => store.refreshTasks({ unlessSaving: true }),
      events: () => store.refreshEvents(),
      projects: () => store.refreshProjects(),
      // Only the list on screen (the owner's members panel loads it when it opens).
      members: async () => {
        const projectId = selected();
        return projectId && store.membersOf === projectId ? store.fetchMembers(projectId) : true;
      },
    };
    const now = [...pending];
    pending.clear();
    const before = selected();
    const session = currentSession();
    const results = await Promise.all(now.map((reload) => loaders[reload]()));
    running = false;
    // Signed out meanwhile (or the board closed): nothing of this is about anyone now.
    if (stopped || currentSession() !== session) {
      pending.clear();
      return;
    }
    // The project on screen left the list without being deleted: you were removed from it (unless
    // you left it yourself, here).
    if (
      before &&
      !selected() &&
      !announced.has(before) &&
      !leftHere.has(before) &&
      !deletedHere.has(before)
    ) {
      toast.info('You no longer have access to this project', {
        description: 'An owner removed you from it.',
      });
    }
    // Dropped as out of date, or failed: again in a moment (with anything that came in meanwhile).
    // Failing again and again (the server is down) waits longer each time instead of asking
    // several times a second; while disconnected, the catch-up on reconnect covers it.
    now.forEach((reload, index) => {
      if (!results[index]) pending.add(reload);
    });
    failures = results.every(Boolean) ? 0 : failures + 1;
    if (pending.size === 0) return;
    if (!socket.connected) {
      pending.clear();
      missed = true;
      return;
    }
    schedule(Math.min(RETRY_MS * 2 ** Math.max(failures - 1, 0), RETRY_MAX_MS));
  }

  const press = () => {
    pressed = true;
  };
  const release = () => {
    if (!pressed) return;
    pressed = false;
    schedule(QUIET_MS);
  };
  window.addEventListener('pointerdown', press, true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  // Let go outside the window, or the window lost focus mid-drag: no pointerup comes.
  window.addEventListener('blur', release);
  // A context menu can open on the press, and its release never reaches the page.
  window.addEventListener('contextmenu', release, true);
  // Back on screen: what came in while hidden is loaded now (a hidden tab's timers run late).
  const onVisible = () => {
    // Hidden mid-press (a switch of tab, or a menu of the system): the press is over.
    if (document.visibilityState === 'hidden') release();
    if (document.visibilityState === 'visible' && pending.size > 0) schedule(0);
  };
  document.addEventListener('visibilitychange', onVisible);
  // --- Cursors: where the others point, and where this tab does ---------------------------------
  socket.on('cursor', (message: CursorMessage) => {
    if (message.projectId !== selected()) return;
    if (message.x === null || message.y === null) liveCursors.hide(message.id);
    else
      liveCursors.move({
        id: message.id,
        userId: message.userId,
        name: message.name,
        x: message.x,
        y: message.y,
        at: message.at,
      });
  });
  // This tab's pointer, at most every CURSOR_MS (the last position is always sent): what it is over
  // (cursor-anchors.ts: a day and row of the chart, a task, a card), and as a fallback fractions of
  // the board area. Worked out when it is sent, so a scroll of the chart under a still pointer is
  // sent too. Hidden when it leaves the board or the window.
  let sentAt = 0;
  let shown = false;
  let pointer: { clientX: number; clientY: number; target: Element | null } | null = null;
  let cursorTimer: ReturnType<typeof setTimeout> | undefined;
  const cursorNow = () => {
    if (!pointer) return null;
    const box = document.querySelector(CURSOR_AREA)?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return null;
    const x = (pointer.clientX - box.left) / box.width;
    const y = (pointer.clientY - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    const at = anchorAt(pointer.clientX, pointer.clientY, pointer.target);
    return at ? { x, y, at } : { x, y };
  };
  const sendCursor = () => {
    cursorTimer = undefined;
    if (!socket.connected || !selected()) return;
    sentAt = Date.now();
    const cursor = cursorNow();
    if (cursor) {
      socket.volatile.emit('cursor', cursor);
      shown = true;
    } else if (shown) {
      // A hide must arrive: not volatile.
      socket.emit('cursor', { x: null, y: null });
      shown = false;
    }
  };
  const pointAt = (place: typeof pointer) => {
    pointer = place;
    if (!place && !shown) return;
    if (cursorTimer) return;
    const wait = Math.max(0, CURSOR_MS - (Date.now() - sentAt));
    cursorTimer = setTimeout(sendCursor, wait);
  };
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    pointAt({
      clientX: event.clientX,
      clientY: event.clientY,
      target: event.target instanceof Element ? event.target : null,
    });
  };
  const onPointerOut = (event: PointerEvent) => {
    // Out of the window (no element under it any more).
    if (!event.relatedTarget) pointAt(null);
  };
  // The chart scrolls under a still pointer (wheel, its scrollbar): the day under it changed.
  const onScroll = () => {
    if (pointer) requestAnimationFrame(() => pointAt(pointer));
  };
  const hideCursor = () => pointAt(null);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('wheel', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  document.addEventListener('pointerout', onPointerOut);
  window.addEventListener('blur', hideCursor);

  const stopWaitingForSaves = onSaveDone(() => {
    if ((pending.size > 0 || pendingRows.length > 0) && !savesInFlight()) schedule(QUIET_MS);
  });

  return () => {
    stopped = true;
    clearTimeout(timer);
    stopFollowing();
    stopSharingSwitch();
    stopWaitingForSaves();
    window.removeEventListener('pointerdown', press, true);
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
    window.removeEventListener('blur', release);
    window.removeEventListener('contextmenu', release, true);
    clearTimeout(rejoinTimer);
    clearTimeout(reconnectTimer);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('wheel', onScroll);
    window.removeEventListener('scroll', onScroll, { capture: true });
    document.removeEventListener('pointerout', onPointerOut);
    window.removeEventListener('blur', hideCursor);
    clearTimeout(cursorTimer);
    forgetLeaving();
    liveCursors.clear();
    socket.disconnect();
  };
}
