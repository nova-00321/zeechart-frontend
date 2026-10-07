import type { StateCreator } from 'zustand';
import { ApiError } from '../api/errors';
import * as projectsApi from '../api/projects';
import type { Project } from '../api/types';
import { toast } from './toast-store';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ProjectSlice {
  projects: Project[];
  selectedProjectId: string | null;
  status: LoadStatus;
  creating: boolean;
  archiving: boolean;
  fetchProjects: () => Promise<void>;
  createProject: (name: string) => Promise<boolean>;
  selectProject: (id: string | null) => void;
  archiveProject: (id: string) => Promise<boolean>;
  reopenProject: (id: string) => Promise<boolean>;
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
  };
};
