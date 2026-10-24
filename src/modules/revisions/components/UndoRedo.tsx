import { useCallback, useEffect } from 'react';
import { onSaveDone } from '../../../shared/api/core/client';
import { RedoIcon, UndoIcon } from '../../../shared/icons/icons';
import Tooltip from '../../../shared/ui/components/Tooltip';
import { editLocked, projectArchived, useAppStore } from '../../../shared/store/app-store';
import { onProjectChanged } from '../../live-sync';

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

export default function UndoRedo() {
  const project = useAppStore((state) =>
    state.projects.find((candidate) => candidate.id === state.selectedProjectId),
  );
  const archived = useAppStore(projectArchived);
  const locked = useAppStore((state) => state.chartLocked) || archived;
  const projectId = project?.id ?? null;
  const editor = project?.role === 'owner' || project?.role === 'editor';
  // Shown only while the project it was loaded for is on screen.
  const state = useAppStore((store) =>
    store.undoOf !== null && store.undoOf === projectId ? store.undoState : null,
  );
  const busy = useAppStore((store) => store.undoBusy);
  const fetchUndoState = useAppStore((store) => store.fetchUndoState);
  const undoStep = useAppStore((store) => store.undoStep);

  // Known now, and again after every change of the project (yours, or someone else's).
  useEffect(() => {
    if (!projectId || !editor) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = (delay = 250) => {
      clearTimeout(timer);
      timer = setTimeout(() => void fetchUndoState(projectId), delay);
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
  }, [projectId, editor, fetchUndoState]);

  const run = useCallback(
    async (direction: 'undo' | 'redo') => {
      if (!projectId || !editor || editLocked(useAppStore.getState())) return;
      await undoStep(projectId, direction);
    },
    [projectId, editor, undoStep],
  );

  // The keys, anywhere on the board but in a text field or an open dialog or menu.
  useEffect(() => {
    if (!editor) return;
    // A button held down: a drag is under way, and an undo now would change the rows under it.
    let held = 0;
    const press = () => held++;
    const letGo = () => (held = 0);
    // A context menu can open on the press (a Mac), and a hidden tab gets no release.
    const onHidden = () => document.visibilityState === 'hidden' && letGo();
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || typing(event.target) || held > 0) return;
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
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', letGo, true);
    window.addEventListener('pointercancel', letGo, true);
    window.addEventListener('blur', letGo);
    window.addEventListener('contextmenu', letGo, true);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('contextmenu', letGo, true);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', letGo, true);
      window.removeEventListener('pointercancel', letGo, true);
      window.removeEventListener('blur', letGo);
    };
  }, [editor, run]);

  if (!project || !editor) return null;
  const button = (direction: 'undo' | 'redo') => {
    const next = state?.[direction] ?? null;
    const label = direction === 'undo' ? 'Undo' : 'Redo';
    const tip = archived
      ? `${label} (the project is archived)`
      : locked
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
