import { useState, type FormEvent } from 'react';
import Input from '../../../shared/ui/components/Input';
import Modal from '../../../shared/ui/components/Modal';
import { useAppStore } from '../../../shared/store/app-store';
import { TASK_NAME_MAX } from '../lib/task-rules';

// The two confirmations a task action can need, shared by the task board and the chart's
// right-click menu so both ask the same way: "Delete …?" and the name of a new group.

/** Asks before deleting `ids`; null keeps it closed. `onDone` is given the ids that are gone. */
export function DeleteTasksDialog({
  ids,
  onClose,
  onDone,
}: {
  ids: string[] | null;
  onClose: () => void;
  onDone?: (ids: string[]) => void;
}) {
  const busy = useAppStore((state) => state.tasksBusy);
  const tasks = useAppStore((state) => state.tasks);
  const target = tasks.find((task) => task.id === ids?.[0]);
  const confirm = async () => {
    if (!ids) return;
    await useAppStore.getState().deleteTasks(ids);
    // Only the ones that are gone: any that could not be deleted stay checked.
    const left = new Set(useAppStore.getState().tasks.map((task) => task.id));
    onDone?.(ids.filter((id) => !left.has(id)));
    onClose();
  };
  return (
    <Modal
      open={ids !== null}
      // Don't let Esc or a click outside close it while the request is running.
      onOpenChange={(open) => !open && !busy && onClose()}
      size="sm"
      title={ids?.length === 1 ? 'Delete this task?' : `Delete ${ids?.length ?? 0} tasks?`}
      description={
        ids?.length === 1 && target ? (
          <>
            <strong className="font-semibold text-ink">{target.name}</strong> will be permanently
            deleted. Tasks inside a deleted group are kept.
          </>
        ) : (
          'Undo brings them back. Tasks inside a deleted group are kept.'
        )
      }
      footer={
        <>
          <Modal.Close asChild>
            <button type="button" className="btn btn-secondary" disabled={busy}>
              Cancel
            </button>
          </Modal.Close>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </>
      }
    />
  );
}

/** Asks for the name of a group that will hold `ids`; null keeps it closed. */
export function GroupTasksDialog({
  ids,
  onClose,
  onDone,
}: {
  ids: string[] | null;
  onClose: () => void;
  onDone?: () => void;
}) {
  const busy = useAppStore((state) => state.tasksBusy);
  const [name, setName] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !ids) return;
    if (await useAppStore.getState().groupTasks(ids, trimmed)) {
      setName('');
      onDone?.();
      onClose();
    }
  };
  return (
    <Modal
      open={ids !== null}
      onOpenChange={(open) => !open && !busy && onClose()}
      size="sm"
      title="Group tasks"
      description={`Create a group holding ${ids?.length ?? 0} ${ids?.length === 1 ? 'task' : 'tasks'}. It spans their dates.`}
    >
      <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
        <Input
          label="Group name"
          size="sm"
          value={name}
          maxLength={TASK_NAME_MAX}
          autoComplete="off"
          required
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex justify-end gap-2">
          <Modal.Close asChild>
            <button type="button" className="btn btn-secondary" disabled={busy}>
              Cancel
            </button>
          </Modal.Close>
          <button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>
            {busy ? 'Grouping…' : 'Create group'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
