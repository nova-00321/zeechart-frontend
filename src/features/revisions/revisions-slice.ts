import type { StateCreator } from 'zustand';
import { savesDone } from '../../api/client';
import { ApiError } from '../../api/errors';
import type { Conflict } from '../../api/row-versions';
import { currentSession } from '../../api/session';
import type { UndoState, Version, VersionSummary } from '../../api/types';
import * as undoApi from '../../api/undo';
import * as versionsApi from '../../api/versions';
import { loadOrder } from '../../store/load-order';
import { muteErrorsSaying, toast } from '../../store/toast-store';
import type { EventSlice } from '../events';
import type { ProjectSlice } from '../projects';
import type { TaskSlice } from '../tasks';

// The project's history (#71): its versions (RevisionPanel), Undo and Redo (UndoRedo), and the
// saves refused because someone else changed the same thing meanwhile (ConflictDialog). What the
// server says lives here; the components keep only what is on screen (a panel open, a dialog).

export interface RevisionsSlice {
  /** The versions of `versionsOf` (the project they were loaded for), newest first. */
  versions: VersionSummary[];
  versionsOf: string | null;
  /** The last load of the versions failed (the panel offers to try again). */
  versionsFailed: boolean;
  savingVersion: boolean;
  restoringVersion: boolean;
  copyingVersion: boolean;
  /** What Undo and Redo would do in `undoOf` (the project it was loaded for). */
  undoState: UndoState | null;
  undoOf: string | null;
  /** An undo or redo is on its way: another waits for it. */
  undoBusy: boolean;
  /** Saves refused by a conflict, asked about one after another (the first is on screen). */
  conflicts: Conflict[];
  /** "Use mine" is sending the save again. */
  conflictBusy: boolean;

  /** Load the versions of a project, quietly. Resolves false when it failed. */
  fetchVersions: (projectId: string) => Promise<boolean>;
  /** "Save a version now". Resolves true on success. */
  saveVersion: (projectId: string) => Promise<boolean>;
  /** Star a version, or take the star off: at once on screen, put back if the server says no. */
  starVersion: (version: VersionSummary) => Promise<boolean>;
  /** Put the whole project back as it was in a version. Resolves true on success. */
  restoreVersion: (
    projectId: string,
    version: Pick<VersionSummary, 'id' | 'number'>,
  ) => Promise<boolean>;
  /** A new project of yours from a version (`from` is the project's name), opened. */
  copyVersion: (version: VersionSummary, from: string) => Promise<boolean>;
  /** One version with what is in it, to look at; null when it couldn't be loaded (said). */
  openVersion: (version: VersionSummary) => Promise<Version | null>;
  /** Load what Undo and Redo would do in a project, quietly. */
  fetchUndoState: (projectId: string) => Promise<void>;
  /** Undo or redo your last change in a project, once your saves are done. */
  undoStep: (projectId: string, direction: 'undo' | 'redo') => Promise<void>;
  /** A save refused by a conflict: asked about after the ones before it. */
  addConflict: (conflict: Conflict) => void;
  /** "Keep theirs": the first conflict is closed. */
  keepTheirs: () => void;
  /** "Use mine": the first conflict's save is sent again over their change. */
  saveMine: () => Promise<void>;
  /** The conflicts not answered are dropped (the board closed). */
  clearConflicts: () => void;
}

type Store = RevisionsSlice & ProjectSlice & TaskSlice & EventSlice;

// Loads that can land out of order (a project opened, then another): a late, older answer is dropped.
const versionLoads = loadOrder();
const undoLoads = loadOrder();

const fail = (title: string, error: unknown) => {
  if (!(error instanceof ApiError)) console.error(error);
  toast.error(title, {
    description: error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
  });
};

export const createRevisionsSlice: StateCreator<Store, [], [], RevisionsSlice> = (set, get) => {
  /** Load what the server has now: this tab isn't told of its own change (live-sync). */
  const reloadBoard = () => {
    void get().refreshTasks();
    void get().refreshEvents();
    void get().refreshProjects();
  };

  return {
    versions: [],
    versionsOf: null,
    versionsFailed: false,
    savingVersion: false,
    restoringVersion: false,
    copyingVersion: false,
    undoState: null,
    undoOf: null,
    undoBusy: false,
    conflicts: [],
    conflictBusy: false,

    fetchVersions: async (projectId) => {
      const asked = currentSession();
      const load = versionLoads.start();
      try {
        const versions = await versionsApi.listVersions(projectId);
        // Signed out meanwhile, another project on screen, or a newer load answered: dropped.
        if (currentSession() !== asked || projectId !== get().selectedProjectId) return true;
        if (!versionLoads.show(load)) return true;
        set({ versions, versionsOf: projectId, versionsFailed: false });
        return true;
      } catch (error) {
        if (!(error instanceof ApiError)) console.error(error);
        if (currentSession() === asked && projectId === get().selectedProjectId) {
          set({ versionsFailed: true });
        }
        return false;
      }
    },

    saveVersion: async (projectId) => {
      set({ savingVersion: true });
      try {
        const version = await versionsApi.saveVersion(projectId);
        toast.success(`Saved as v${version.number}`);
        void get().fetchVersions(projectId);
        return true;
      } catch (error) {
        fail("Couldn't save a version", error);
        return false;
      } finally {
        set({ savingVersion: false });
      }
    },

    starVersion: async (version) => {
      const flip = (starred: boolean) =>
        set((state) => ({
          versions: state.versions.map((item) =>
            item.id === version.id ? { ...item, starred } : item,
          ),
        }));
      flip(!version.starred);
      try {
        await versionsApi.starVersion(version.id, !version.starred);
        return true;
      } catch (error) {
        flip(version.starred);
        fail("Couldn't change the star", error);
        return false;
      }
    },

    restoreVersion: async (projectId, version) => {
      set({ restoringVersion: true });
      try {
        const result = await versionsApi.restoreVersion(version.id);
        toast.success(`Restored v${version.number}`, {
          description:
            result.savedAs !== null
              ? `What was there is kept as v${result.savedAs}.`
              : 'What was there is already a version.',
        });
        reloadBoard();
        void get().fetchVersions(projectId);
        return true;
      } catch (error) {
        fail(`Couldn't restore v${version.number}`, error);
        return false;
      } finally {
        set({ restoringVersion: false });
      }
    },

    copyVersion: async (version, from) => {
      set({ copyingVersion: true });
      try {
        const made = await versionsApi.copyVersion(version.id);
        toast.success(`Created “${made.name}”`, {
          description: `A new project of yours, from v${version.number}. “${from}” is unchanged.`,
        });
        await get().loadProjectsNow();
        get().selectProject(made.id);
        return true;
      } catch (error) {
        fail("Couldn't create the project", error);
        return false;
      } finally {
        set({ copyingVersion: false });
      }
    },

    openVersion: async (version) => {
      try {
        return await versionsApi.getVersion(version.id);
      } catch (error) {
        fail(`Couldn't open v${version.number}`, error);
        return null;
      }
    },

    fetchUndoState: async (projectId) => {
      const asked = currentSession();
      const load = undoLoads.start();
      try {
        const undoState = await undoApi.getUndoState(projectId);
        if (currentSession() !== asked || projectId !== get().selectedProjectId) return;
        if (!undoLoads.show(load)) return;
        set({ undoState, undoOf: projectId });
      } catch (error) {
        if (!(error instanceof ApiError)) console.error(error);
      }
    },

    undoStep: async (projectId, direction) => {
      if (get().undoBusy) return;
      set({ undoBusy: true });
      try {
        await savesDone();
        // Another project was opened while this waited: not this one's to undo.
        if (get().selectedProjectId !== projectId) return;
        // Done quietly (the board shows it); only a refusal is said.
        await undoApi.step(projectId, direction);
        reloadBoard();
      } catch (error) {
        if (!(error instanceof ApiError)) console.error(error);
        toast.info(direction === 'undo' ? "Couldn't undo" : "Couldn't redo", {
          description:
            error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
        });
      } finally {
        set({ undoBusy: false });
        void get().fetchUndoState(projectId);
      }
    },

    addConflict: (conflict) => {
      // The screen that made the save would say it failed too: the dialog says it instead.
      muteErrorsSaying(conflict.message);
      set((state) => ({ conflicts: [...state.conflicts, conflict] }));
      reloadBoard();
    },

    keepTheirs: () => {
      if (get().conflictBusy) return;
      set((state) => ({ conflicts: state.conflicts.slice(1) }));
    },

    saveMine: async () => {
      const conflict = get().conflicts[0];
      if (!conflict || get().conflictBusy) return;
      set({ conflictBusy: true });
      const result = await conflict.retry().catch(() => 'failed' as const);
      // This conflict is answered. Changed again meanwhile: that new conflict is already queued, and
      // the dialog shows it (who changed what this time), so nothing more is said here.
      set((state) => ({ conflictBusy: false, conflicts: state.conflicts.slice(1) }));
      reloadBoard();
      if (result === 'failed') {
        toast.error("Couldn't save your change", {
          description: 'It is no longer there, or the server could not be reached. Try once more.',
        });
      }
    },

    clearConflicts: () => set({ conflicts: [], conflictBusy: false }),
  };
};
