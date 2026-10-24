import { ROUTES } from '../../shared/api/routes';
import type { StateCreator } from 'zustand';
import { savesInFlight, savesStarted } from '../../shared/api/core/client';
import { currentSession } from '../../shared/api/core/session';
import { ApiError, ConflictError, messageOf } from '../../shared/api/core/errors';
import { send } from '../../shared/api';
import type { Project, RowChanges } from '../../shared/api/types';
import { loadOrder } from '../../shared/store/load-order';
import { toast } from '../../shared/store/toast-store';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Projects this tab deleted: live-sync does not say "an owner removed you" for them. */
export const deletedHere = new Set<string>();

export interface ProjectSlice {
  projects: Project[];
  selectedProjectId: string | null;
  status: LoadStatus;
  creating: boolean;
  archiving: boolean;
  renaming: boolean;
  deleting: boolean;
  fetchProjects: () => Promise<void>;
  /**
   * Load the list again, quietly (no loading state): another tab renamed, archived or deleted a
   * project (see live-sync). A selected project that is gone is unselected. Resolves false when the
   * answer was dropped because a save of this tab was out or began while it loaded.
   */
  refreshProjects: () => Promise<boolean>;
  /**
   * Load the list again now, after a change this tab just made to it (left a project, made a copy):
   * not dropped for a save, as `refreshProjects` may be. Resolves false when it failed.
   */
  loadProjectsNow: () => Promise<boolean>;
  /**
   * A project's own fields after someone's write (backend #75: a live message), merged into its
   * entry in the list (your role in it stays). Resolves false when there were none (load again).
   */
  applyProjectFields: (fields: RowChanges['project']) => boolean;
  createProject: (name: string) => Promise<boolean>;
  selectProject: (id: string | null) => void;
  /** Give a project a new name (owners). Resolves true on success; a failure is a toast. */
  renameProject: (id: string, name: string) => Promise<boolean>;
  archiveProject: (id: string) => Promise<boolean>;
  reopenProject: (id: string) => Promise<boolean>;
  /** Permanently delete a project. Resolves true on success. */
  deleteProject: (id: string) => Promise<boolean>;
}

// The loads of the project list (on start, after a change, after another tab's): a late, older answer
// is dropped. An older list could otherwise lack a project just made, and leave it.
const projectLoads = loadOrder();

export const createProjectSlice: StateCreator<ProjectSlice> = (set, get) => {
  /**
   * The list, quietly. `savesAtStart`: dropped (false) when a save of this tab began while it
   * loaded (its answer may be from before the save); null: kept whatever happened meanwhile.
   */
  const load = async (savesAtStart: number | null): Promise<boolean> => {
    try {
      const asked = currentSession();
      const order = projectLoads.start();
      const projects = await send('get', ROUTES.projects.root);
      // Signed out (or in as someone else) meanwhile: not this account's list.
      if (currentSession() !== asked) return true;
      if (savesAtStart !== null && savesStarted() !== savesAtStart) return false;
      // A newer load already answered: this list is older.
      if (!projectLoads.show(order)) return true;
      set((state) => ({
        projects,
        // Newer than the first load still on its way, it is what that one would show.
        ...(state.status === 'loading' ? { status: 'ready' as const } : {}),
        selectedProjectId: projects.some((project) => project.id === state.selectedProjectId)
          ? state.selectedProjectId
          : null,
      }));
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  };

  const changeArchived = async (id: string, action: 'archive' | 'reopen'): Promise<boolean> => {
    if (get().archiving) return false;
    set({ archiving: true });
    try {
      const archived = action === 'archive';
      const updated = await send('patch', ROUTES.projects.byId, {
        params: { path: { id } },
        body: { archived },
        fallback: archived ? "Couldn't archive the project." : "Couldn't reopen the project.",
      });
      set((state) => ({
        projects: state.projects.map((project) => (project.id === id ? updated : project)),
        archiving: false,
      }));
      if (action === 'archive') {
        toast.success('Project archived', {
          description: `“${updated.name}” is archived.`,
          action: { label: 'Undo', onClick: () => void get().reopenProject(id) },
        });
      } else {
        toast.success('Project reopened', { description: `“${updated.name}” is active again.` });
      }
      return true;
    } catch (error) {
      set({ archiving: false });
      toast.error(
        action === 'archive' ? "Couldn't archive the project" : "Couldn't reopen the project",
        {
          description: messageOf(error),
        },
      );
      return false;
    }
  };

  return {
    projects: [],
    selectedProjectId: null,
    status: 'idle',
    creating: false,
    archiving: false,
    renaming: false,
    deleting: false,

    fetchProjects: async () => {
      if (get().status === 'loading') return;
      set({ status: 'loading' });
      const asked = currentSession();
      const order = projectLoads.start();
      try {
        const projects = await send('get', ROUTES.projects.root);
        // Signed out (or in as someone else) meanwhile: not this account's list.
        if (currentSession() !== asked) return;
        // A newer load already answered: this list is older.
        if (!projectLoads.show(order)) return;
        set((state) => ({
          projects,
          status: 'ready',
          selectedProjectId: projects.some((project) => project.id === state.selectedProjectId)
            ? state.selectedProjectId
            : null,
        }));
      } catch (error) {
        // Signed out meanwhile (a 401 ends the session first): nothing to say about this list.
        if (currentSession() !== asked || projectLoads.outdated(order)) return;
        set({ status: 'error' });
        toast.error("Couldn't load projects", {
          description: messageOf(error),
          action: { label: 'Retry', onClick: () => void get().fetchProjects() },
        });
      }
    },

    refreshProjects: async () => {
      if (savesInFlight()) return false;
      return load(savesStarted());
    },

    loadProjectsNow: () => load(null),

    applyProjectFields: (fields) => {
      if (!fields) return false;
      set((state) => {
        const shown = state.projects.find((project) => project.id === fields.id);
        // Not in the list (none of yours), or not newer than what is shown: nothing to change.
        if (!shown || fields.version < shown.version) return state;
        const next = { ...shown, ...fields, description: fields.description ?? undefined };
        const same =
          next.name === shown.name &&
          next.description === shown.description &&
          next.archived === shown.archived;
        if (same && next.version === shown.version) return state;
        return {
          projects: state.projects.map((project) => (project.id === fields.id ? next : project)),
        };
      });
      return true;
    },

    createProject: async (name) => {
      if (get().creating) return false;
      set({ creating: true });
      try {
        const project = await send('post', ROUTES.projects.root, { body: { name } });
        set((state) => ({
          projects: [project, ...state.projects],
          selectedProjectId: project.id,
          creating: false,
        }));
        toast.success('Project created', { description: `“${project.name}” is ready.` });
        return true;
      } catch (error) {
        set({ creating: false });
        toast.error("Couldn't create the project", {
          description: messageOf(error),
        });
        return false;
      }
    },

    selectProject: (id) => set({ selectedProjectId: id }),

    renameProject: async (id, name) => {
      if (get().renaming) return false;
      set({ renaming: true });
      try {
        const updated = await send('patch', ROUTES.projects.byId, {
          params: { path: { id } },
          body: { name },
        });
        set((state) => ({
          projects: state.projects.map((project) => (project.id === id ? updated : project)),
          renaming: false,
        }));
        toast.success('Project renamed', { description: `It is now “${updated.name}”.` });
        return true;
      } catch (error) {
        set({ renaming: false });
        // Someone else changed it meanwhile: the conflict dialog says so (Keep theirs / Use mine).
        if (!(error instanceof ConflictError)) {
          toast.error("Couldn't rename the project", {
            description: messageOf(error),
          });
        }
        return false;
      }
    },

    archiveProject: (id) => changeArchived(id, 'archive'),
    reopenProject: (id) => changeArchived(id, 'reopen'),

    deleteProject: async (id) => {
      if (get().deleting) return false;
      set({ deleting: true });
      const name = get().projects.find((project) => project.id === id)?.name;
      // Drop the project from the list, and from the selection if it was the selected one.
      const removeFromList = () =>
        set((state) => ({
          projects: state.projects.filter((project) => project.id !== id),
          selectedProjectId: state.selectedProjectId === id ? null : state.selectedProjectId,
          deleting: false,
        }));
      try {
        deletedHere.add(id);
        await send('delete', ROUTES.projects.byId, { params: { path: { id } } });
        removeFromList();
        toast.success('Project deleted', {
          description: name ? `“${name}” was deleted.` : undefined,
        });
        return true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          // Already gone (someone else deleted it): the list should say so too.
          removeFromList();
          toast.info('This project already removed');
        } else {
          // A real failure (network, server, ...): the project is still there, so keep it listed.
          set({ deleting: false });
          toast.error("Couldn't delete the project", {
            description: messageOf(error),
          });
        }
        return false;
      }
    },
  };
};
