import { useEffect, useState } from 'react';
import { type Conflict, onConflict } from '../../api/row-versions';
import Modal from '../../components/ui/Modal';
import { useAppStore } from '../../store/app-store';
import { muteErrorsSaying, toast } from '../../store/toast-store';

// When a save is refused because someone else changed the same thing meanwhile (backend #21), this
// says who changed what, and lets the user choose: keep their change (what is on the board now), or
// put theirs over it ("Use mine", the same save sent again on top of what is there). The screen that
// made the save has already put back what it showed; the board is loaded again either way.

/** Load what the server has now (the conflict means this tab's copy is out of date). */
const reloadBoard = () => {
  const store = useAppStore.getState();
  void store.refreshTasks();
  void store.refreshEvents();
  void store.refreshProjects();
};

export default function ConflictDialog() {
  // One save after another can be refused (a drag of several bars): each is asked about in turn.
  const [queue, setQueue] = useState<Conflict[]>([]);
  const conflict = queue[0] ?? null;
  const next = () => setQueue((current) => current.slice(1));
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      onConflict((refused) => {
        // The screen that made the save would say it failed too: this dialog says it instead.
        muteErrorsSaying(refused.message);
        setQueue((current) => [...current, refused]);
        reloadBoard();
      }),
    [],
  );

  const close = () => {
    if (!busy) next();
  };

  const saveMine = async () => {
    if (!conflict) return;
    setBusy(true);
    const ok = await conflict.retry().catch(() => false);
    setBusy(false);
    next();
    reloadBoard();
    if (!ok) {
      toast.error("Couldn't save your change", {
        description: 'It changed again, or it is no longer there. Try once more.',
      });
    }
  };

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
