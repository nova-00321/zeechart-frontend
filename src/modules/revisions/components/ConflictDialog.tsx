import { useEffect } from 'react';
import { onConflict } from '../../../shared/api/core/row-versions';
import Modal from '../../../shared/ui/components/Modal';
import { useAppStore } from '../../../shared/store/app-store';

// When a save is refused because someone else changed the same thing meanwhile (backend #21), this
// says who changed what, and lets the user choose: keep their change (what is on the board now), or
// put theirs over it ("Use mine", the same save sent again on top of what is there). The screen that
// made the save has already put back what it showed; the board is loaded again either way. The
// queue and the choices live in the revisions slice.

export default function ConflictDialog() {
  // One save after another can be refused (a drag of several bars): each is asked about in turn.
  const conflict = useAppStore((state) => state.conflicts[0] ?? null);
  const busy = useAppStore((state) => state.conflictBusy);
  const addConflict = useAppStore((state) => state.addConflict);
  const close = useAppStore((state) => state.keepTheirs);
  const saveMine = useAppStore((state) => state.saveMine);
  const clearConflicts = useAppStore((state) => state.clearConflicts);

  // Heard while the board is open; leaving it drops the ones not answered (as before #71).
  useEffect(() => {
    const stop = onConflict(addConflict);
    return () => {
      stop();
      clearConflicts();
    };
  }, [addConflict, clearConflicts]);

  const who = conflict?.details.changedBy?.name ?? 'Someone';
  return (
    <Modal
      open={conflict !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title={`${who} changed it meanwhile`}
      description={conflict?.message}
      size="sm"
      hideClose
    >
      <div className="flex flex-col gap-4">
        <p className="text-body text-ink-muted">
          The board now shows their change. Keep it, or save yours over it.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>
            Keep theirs
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void saveMine()}
          >
            {busy ? 'Saving…' : 'Use mine'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
