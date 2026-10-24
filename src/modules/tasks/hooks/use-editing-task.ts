import { useCallback, useEffect, useState } from 'react';
import { useAppStore } from '../../../shared/store/app-store';
import { toast } from '../../../shared/store/toast-store';
import { deletedHere } from '../task-slice';

/**
 * The task open in the Edit task dialog, by id. If it goes while the dialog is open (someone else
 * deleted it, or an undo took it away), the dialog closes and says so, instead of vanishing.
 */
export function useEditingTask() {
  const tasks = useAppStore((state) => state.tasks);
  const projectId = useAppStore((state) => state.tasksProjectId);
  const status = useAppStore((state) => state.tasksStatus);
  // With the project it belongs to: on another project the dialog just closes, without a word.
  const [open, setOpen] = useState<{ id: string; projectId: string | null } | null>(null);
  const editing = open ? tasks.find((task) => task.id === open.id) : undefined;
  const gone = open !== null && !editing;

  useEffect(() => {
    if (!gone) return;
    if (open.projectId === projectId && status === 'ready' && !deletedHere.has(open.id)) {
      toast.info('This task was deleted', { description: 'It is no longer in the project.' });
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(null);
  }, [gone, open, projectId, status]);

  const setEditingId = useCallback(
    (id: string | null) =>
      setOpen(id ? { id, projectId: useAppStore.getState().tasksProjectId } : null),
    [],
  );
  return [editing, setEditingId] as const;
}
