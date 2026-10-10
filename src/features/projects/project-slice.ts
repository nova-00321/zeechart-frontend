import type { StateCreator } from 'zustand';
import { savesInFlight, savesStarted } from '../../api/client';
import { ApiError } from '../../api/errors';
import * as projectsApi from '../../api/projects';
import type { Project } from '../../api/types';
import { toast } from '../../store/toast-store';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ProjectSlice {
  projects: Project[];
  selectedProjectId: string | null;
  status: LoadStatus;
  creating: boolean;
  archiving: boolean;
  deleting: boolean;
  fetchProjects: () => Promise<void>;
  /**
   * Load the list again, quietly (no loading state): another tab renamed, archived or deleted a
   * project (see live-sync). A selected project that is gone is unselected. Resolves false when the
   * answer was dropped because a save of this tab was out or began while it loaded.
   */
  refreshProjects: () => Promise<boolean>;
  createProject: (name: string) => Promise<boolean>;
  selectProject: (id: string | null) => void;
  archiveProject: (id: string) => Promise<boolean>;
  reopenProject: (id: string) => Promise<boolean>;
  /** Permanently delete a project. Resolves true on success. */
  deleteProject: (id: string) => Promise<boolean>;
}

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  console.error(error);
  return fallback;
}

export const createProjectSlice: StateCreator<ProjectSlice> = (set, get) => {
  const changeArchived = async (id: string, action: 'archive' | 'reopen'): Promise<boolean> => {
    if (get().archiving) return false;
    set({ archiving: true });
    try {
      const updated = await (action === 'archive'
        ? projectsApi.archiveProject(id)
        : projectsApi.reopenProject(id));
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
          description: messageOf(error, 'Something went wrong. Try again.'),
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
    deleting: false,

    fetchProjects: async () => {
      if (get().status === 'loading') return;
      set({ status: 'loading' });
      try {
        const projects = await projectsApi.listProjects();
        set((state) => ({
          projects,
          status: 'ready',
          selectedProjectId: projects.some((project) => project.id === state.selectedProjectId)
            ? state.selectedProjectId
            : null,
        }));
      } catch (error) {
        set({ status: 'error' });
        toast.error("Couldn't load projects", {
          description: messageOf(error, 'Something went wrong. Try again.'),
          action: { label: 'Retry', onClick: () => void get().fetchProjects() },
        });
      }
    },

    refreshProjects: async () => {
      if (savesInFlight()) return false;
      const savesAtStart = savesStarted();
      try {
        const projects = await projectsApi.listProjects();
        if (savesStarted() !== savesAtStart) return false;
        set((state) => ({
          projects,
          selectedProjectId: projects.some((project) => project.id === state.selectedProjectId)
            ? state.selectedProjectId
            : null,
        }));
        return true;
      } catch (error) {
        console.error(error);
        return false;
      }
    },

    createProject: async (name) => {
      if (get().creating) return false;
      set({ creating: true });
      try {
        const project = await projectsApi.createProject({ name });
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
          description: messageOf(error, 'Something went wrong. Try again.'),
        });
        return false;
      }
    },

    selectProject: (id) => set({ selectedProjectId: id }),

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
        await projectsApi.deleteProject(id);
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
            description: messageOf(error, 'Something went wrong. Try again.'),
          });
        }
        return false;
      }
    },
  };
};
