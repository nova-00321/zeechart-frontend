import { useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useAppStore } from '../../../shared/store/app-store';
import { toast } from '../../../shared/store/toast-store';

/** The board's address for a project (null: no project selected). */
export const boardPath = (projectId: string | null) =>
  projectId ? `/board/${projectId}` : '/board';

/**
 * Keeps the address and the selected project the same: /board/<project id>.
 *
 * - Address to selection: opening or pasting an address, or Back / Forward, selects that project
 *   once the project list is loaded. An id that is not in the list is said so and dropped.
 * - Selection to address: picking a project (a new history entry, so Back returns to the one
 *   before), creating one, or losing it (deleted, here or by someone else: the entry is replaced,
 *   so Back does not lead to a project that is gone).
 */
export function useProjectRoute() {
  const { projectId: inAddress = null } = useParams<{ projectId?: string }>();
  const navigate = useNavigate();
  const status = useAppStore((state) => state.status);
  const projects = useAppStore((state) => state.projects);

  // The address now, for the store subscription below (it outlives renders).
  const address = useRef(inAddress);
  useEffect(() => {
    address.current = inAddress;
  }, [inAddress]);
  // The project just unselected: the address is on its way off it (below). One that left the list
  // (deleted, or you were removed from it) was already told where that was noticed, so the address
  // still pointing at it for a moment is not "not found".
  const unselected = useRef<string | null>(null);

  // Address to selection.
  useEffect(() => {
    if (status !== 'ready') return;
    const { selectedProjectId, selectProject } = useAppStore.getState();
    if (inAddress === selectedProjectId) return;
    if (inAddress !== null && inAddress === unselected.current) return;
    unselected.current = null;
    if (inAddress === null) {
      // /board with a project selected: the address follows the selection (below) instead.
      if (selectedProjectId) void navigate(boardPath(selectedProjectId), { replace: true });
      return;
    }
    if (projects.some((project) => project.id === inAddress)) {
      selectProject(inAddress);
      return;
    }
    toast.error('Project not found', {
      description: 'It may have been deleted, or the address is wrong.',
    });
    void navigate(boardPath(selectedProjectId), { replace: true });
  }, [inAddress, status, projects, navigate]);

  // Selection to address.
  useEffect(
    () =>
      useAppStore.subscribe((state, previous) => {
        const id = state.selectedProjectId;
        if (id === previous.selectedProjectId || id === address.current) return;
        if (id === null) unselected.current = previous.selectedProjectId;
        // Picked: a new entry. Unselected (the project is gone): replace, Back must not lead there.
        void navigate(boardPath(id), { replace: id === null });
      }),
    [navigate],
  );
}
