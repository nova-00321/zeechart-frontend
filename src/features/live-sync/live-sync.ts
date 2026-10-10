import { io } from 'socket.io-client';
import { CLIENT_ID, onSaveDone, savesInFlight } from '../../api/client';
import { useAppStore } from '../../store/app-store';
import { toast } from '../../store/toast-store';

// Live project sync: when someone else saves a change to the project on screen, the server says so
// over socket.io and this tab loads what changed again (backend docs/realtime.md). The message only
// says "go and fetch"; the data comes from the REST API through the store's usual loaders.
//
// It must never get in the way of what this tab is doing. A reload landing mid-drag would make a
// bar or row jump, and one that answers with what was there before this tab's own save would undo
// it on screen for a moment. So reloads wait while a pointer is held down (any drag: bars, edges,
// rows, events, links, panning) and while a save of this tab is out; the store also drops a reload
// a save overtook (unlessSaving), and it is tried again. Several messages close together make one
// reload of each kind. Invisible when it works: no spinner, no toast (except for a project that
// someone else deleted while it was open).

type Entity = 'project' | 'task' | 'dependency' | 'event';
interface ChangeMessage {
  projectId: string;
  entity: Entity;
  action: 'create' | 'update' | 'delete' | 'resync';
  id?: string;
}

/** Who has a project open: tabs' client ids (or guest:<socket id>), in the order they came. */
interface PresenceMessage {
  projectId: string;
  members: string[];
}

type Reload = 'tasks' | 'events' | 'projects';
// Tasks and links load together: a link change can move tasks, and the reverse.
const RELOADS: Record<Entity, Reload[]> = {
  task: ['tasks'],
  dependency: ['tasks'],
  event: ['events'],
  project: ['projects'],
};
const EVERYTHING: Reload[] = ['tasks', 'events', 'projects'];

/** Messages within this many milliseconds share one reload. */
const QUIET_MS = 150;
/** A reload dropped as out of date (see above) is tried again after this long. */
const RETRY_MS = 400;

/** Connects and follows the selected project. Returns the function that stops it all. */
export function startLiveSync(): () => void {
  // Connected only while the toolbar's Share switch is on (see below).
  const socket = io(import.meta.env.VITE_API_BASE_URL, {
    auth: { clientId: CLIENT_ID },
    autoConnect: false,
  });
  const pending = new Set<Reload>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pressed = false;
  let running = false;
  // Whether changes may have been missed: after a dropped connection, or while Share was off
  // (from the start too). The next connect catches up once.
  let missed = false;

  const selected = () => useAppStore.getState().selectedProjectId;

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
          // Not fatal: the board still works, it just won't hear of others' changes.
          if (error || !answer?.ok)
            console.warn('Live sync: could not join', projectId, error ?? answer);
        },
      );
  };
  const stopFollowing = useAppStore.subscribe((state, previous) => {
    if (state.selectedProjectId === previous.selectedProjectId) return;
    // What was waiting was about the other project, and so were its members.
    pending.clear();
    useAppStore.getState().setLiveMembers([]);
    join(state.selectedProjectId);
  });

  socket.on('connect', () => {
    join(selected());
    // Back after a dropped connection, or Share switched on: catch up once on what was missed.
    if (missed) queue(EVERYTHING);
    missed = false;
  });
  // A dropped connection (socket.io reconnects by itself), or Share switched off.
  socket.on('disconnect', () => {
    missed = true;
    // Not connected: who else is here is not known.
    useAppStore.getState().setLiveMembers([]);
  });

  // Who has the project on screen open (this tab too), each time that changes.
  socket.on('presence', (message: PresenceMessage) => {
    if (message.projectId === selected()) useAppStore.getState().setLiveMembers(message.members);
  });

  // --- The Share switch --------------------------------------------------------------------------
  const share = (on: boolean) => {
    if (on) {
      socket.connect();
      return;
    }
    // Off: nothing more comes in, and what was waiting is dropped; on again catches up.
    clearTimeout(timer);
    pending.clear();
    missed = true;
    socket.disconnect();
  };
  const stopSharingSwitch = useAppStore.subscribe((state, previous) => {
    if (state.liveSharing !== previous.liveSharing) share(state.liveSharing);
  });
  if (useAppStore.getState().liveSharing) socket.connect();
  else missed = true;

  socket.on('changed', (message: ChangeMessage) => {
    // About a project that is no longer on screen (it was switched a moment ago).
    if (message.projectId !== selected()) return;
    if (message.entity === 'project' && message.action === 'delete') {
      toast.info('This project was deleted', { description: 'Someone else deleted it.' });
    }
    queue(message.action === 'resync' ? EVERYTHING : RELOADS[message.entity]);
  });

  // --- Reloading, never in the way --------------------------------------------------------------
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
    if (!useAppStore.getState().liveSharing) {
      pending.clear();
      return;
    }
    if (pending.size === 0 || running) return;
    // Waits for the pointer to be let go and for this tab's saves; those call schedule again.
    if (pressed || savesInFlight()) return;
    running = true;
    const store = useAppStore.getState();
    const loaders: Record<Reload, () => Promise<boolean>> = {
      tasks: () => store.refreshTasks({ unlessSaving: true }),
      events: () => store.refreshEvents(),
      projects: () => store.refreshProjects(),
    };
    const now = [...pending];
    pending.clear();
    const results = await Promise.all(now.map((reload) => loaders[reload]()));
    running = false;
    // Dropped as out of date: again in a moment (with anything that came in meanwhile).
    now.forEach((reload, index) => {
      if (!results[index]) pending.add(reload);
    });
    if (pending.size > 0) schedule(RETRY_MS);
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
  const stopWaitingForSaves = onSaveDone(() => {
    if (pending.size > 0 && !savesInFlight()) schedule(QUIET_MS);
  });

  return () => {
    clearTimeout(timer);
    stopFollowing();
    stopSharingSwitch();
    stopWaitingForSaves();
    window.removeEventListener('pointerdown', press, true);
    window.removeEventListener('pointerup', release, true);
    window.removeEventListener('pointercancel', release, true);
    window.removeEventListener('blur', release);
    socket.disconnect();
  };
}
