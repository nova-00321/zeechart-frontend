import { useCallback, useEffect, useRef, useState } from 'react';
import { onSaveDone, savesInFlight } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { UndoState } from '../../api/types';
import * as undoApi from '../../api/undo';
import { RedoIcon, UndoIcon } from '../../components/icons/icons';
import Tooltip from '../../components/ui/Tooltip';
import { useAppStore } from '../../store/app-store';
import { toast } from '../../store/toast-store';
import { onProjectChanged } from '../live-sync';

// Undo and Redo of your own changes in the project on screen (backend: UndoService), in the
// toolbar and on the keyboard: Ctrl+Z undoes, Ctrl+Y (or Ctrl+Shift+Z) redoes; ⌘ on a Mac. Only
// your own changes, from any tab or device; someone else's change to the same thing since makes
// the server refuse (it is said why), so nothing of theirs is overwritten. In a text field the keys
// keep their own meaning (undo the typing). Off for viewers, and while the chart is locked.

const isMac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform);
const KEYS = { undo: isMac ? '⌘Z' : 'Ctrl+Z', redo: isMac ? '⇧⌘Z' : 'Ctrl+Y' };

/** Typing in a field: the keys are its own. */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Resolves when this tab has no save out (an undo must come after the change it undoes). */
const savesDone = () =>
  new Promise<void>((resolve) => {
    if (!savesInFlight()) return resolve();
    const stop = onSaveDone(() => {
      if (savesInFlight()) return;
      stop();
      resolve();
    });
  });

export default function UndoRedo() {
  const project = useAppStore((state) =>
    state.projects.find((candidate) => candidate.id === state.selectedProjectId),
  );
  const locked = useAppStore((state) => state.chartLocked);
  const [loaded, setLoaded] = useState<{ projectId: string; state: UndoState } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const projectId = project?.id ?? null;
  const editor = project?.role === 'owner' || project?.role === 'editor';
  const state = loaded && loaded.projectId === projectId ? loaded.state : null;

  const reload = useCallback(async () => {
    if (!projectId) return;
    try {
      const next = await undoApi.getUndoState(projectId);
      setLoaded({ projectId, state: next });
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
    }
  }, [projectId]);

  // Known now, and again after every change of the project (yours, or someone else's).
  useEffect(() => {
    if (!projectId || !editor) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = (delay = 250) => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), delay);
    };
    soon(0);
    const stopOwn = onSaveDone(() => soon());
    const stopRemote = onProjectChanged((changed) => {
      if (changed === projectId) soon();
    });
    return () => {
      clearTimeout(timer);
      stopOwn();
      stopRemote();
    };
  }, [projectId, editor, reload]);

  const run = useCallback(
    async (direction: 'undo' | 'redo') => {
      if (!projectId || !editor || busyRef.current || useAppStore.getState().chartLocked) return;
      busyRef.current = true;
      setBusy(true);
      try {
        await savesDone();
        // Done quietly (the board shows it); only a refusal is said.
        await undoApi.step(projectId, direction);
        // This tab isn't told of its own change: load what it changed here.
        const store = useAppStore.getState();
        void store.refreshTasks();
        void store.refreshEvents();
        void store.refreshProjects();
      } catch (error) {
        if (!(error instanceof ApiError)) console.error(error);
        toast.info(direction === 'undo' ? "Couldn't undo" : "Couldn't redo", {
          description:
            error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
        });
      } finally {
        busyRef.current = false;
        setBusy(false);
        void reload();
      }
    },
    [projectId, editor, reload],
  );

  // The keys, anywhere on the board but in a text field or an open dialog or menu.
  useEffect(() => {
    if (!editor) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || typing(event.target)) return;
      // Not while a dialog or menu is open: the change would happen behind it, unseen (and a
      // dialog showing the old values would then save them back).
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      if (!(isMac ? event.metaKey : event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      const direction =
        key === 'z' ? (event.shiftKey ? 'redo' : 'undo') : key === 'y' && !isMac ? 'redo' : null;
      if (!direction) return;
      event.preventDefault();
      void run(direction);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor, run]);

  if (!project || !editor) return null;
  const button = (direction: 'undo' | 'redo') => {
    const next = state?.[direction] ?? null;
    const label = direction === 'undo' ? 'Undo' : 'Redo';
    const tip = locked
      ? `${label} (the chart is locked)`
      : next
        ? `${label}: ${next.summary} (${KEYS[direction]})`
        : `Nothing to ${direction} (${KEYS[direction]})`;
    return (
      <Tooltip content={tip}>
        {/* The tooltip needs an element that takes the pointer even when the button is disabled. */}
        <span className="inline-flex">
          <button
            type="button"
            aria-label={label}
            aria-keyshortcuts={direction === 'undo' ? 'Control+Z' : 'Control+Y'}
            className="btn btn-sm btn-ghost btn-icon"
            disabled={busy || locked || !next}
            onClick={() => void run(direction)}
          >
            {direction === 'undo' ? <UndoIcon /> : <RedoIcon />}
          </button>
        </span>
      </Tooltip>
    );
  };
  return (
    <div role="group" aria-label="Undo and redo" className="flex shrink-0 items-center">
      {button('undo')}
      {button('redo')}
    </div>
  );
}
