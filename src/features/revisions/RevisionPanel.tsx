import { useCallback, useEffect, useRef, useState } from 'react';
import { onSaveDone } from '../../api/client';
import { ApiError } from '../../api/errors';
import * as versionsApi from '../../api/versions';
import type { Version, VersionSummary } from '../../api/types';
import { HistoryIcon } from '../../components/icons/icons';
import Modal from '../../components/ui/Modal';
import Popover from '../../components/ui/Popover';
import Tooltip from '../../components/ui/Tooltip';
import { useAppStore } from '../../store/app-store';
import { toast } from '../../store/toast-store';
import { onProjectChanged } from '../live-sync';
import VersionPreview, { type VersionContent } from './VersionPreview';

// The version history of the project on screen (backend #19): whole-project versions, newest
// first. Versions save themselves as the project changes (at most one every 10 minutes; the 30
// newest are kept, besides starred and manually saved ones) and can be
// saved by hand ("Save a version now"); a star marks the ones worth keeping an eye on. View shows a
// version as it was, without touching the board; Restore asks first (and offers to make a new
// project from the version instead), then puts the whole project back as it was, after keeping the
// present state as a version, so a restore can be undone the same way. Every
// member sees the list; editors and owners save, star and restore.
//
// It loads when opened and again whenever the project changes (someone else's change from the live
// connection, or a save of this tab), as long as it is open.

const when = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const fullWhen = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** "auto", "saved by Olive", "before a restore". */
const kindOf = (version: VersionSummary) =>
  version.kind === 'auto'
    ? 'auto'
    : version.kind === 'manual'
      ? `saved by ${version.createdBy?.name ?? 'someone'}`
      : 'before a restore';

const StarIcon = ({ filled }: { filled: boolean }) => (
  <svg
    viewBox="0 0 16 16"
    aria-hidden
    className="size-4"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth={1.4}
    strokeLinejoin="round"
  >
    <path d="M8 1.9l1.85 3.75 4.15.6-3 2.92.7 4.12L8 11.35l-3.7 1.94.7-4.12-3-2.92 4.15-.6z" />
  </svg>
);

export default function RevisionPanel() {
  const project = useAppStore((state) =>
    state.projects.find((candidate) => candidate.id === state.selectedProjectId),
  );
  const [open, setOpen] = useState(false);
  // The list, with the project it was loaded for: shown only while that project is on screen.
  const [loaded, setLoaded] = useState<{ projectId: string; list: VersionSummary[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  // The version Restore asks about (a dialog), and whether a copy is being made from it.
  const [asking, setAsking] = useState<VersionSummary | null>(null);
  const [copying, setCopying] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [viewing, setViewing] = useState<Version | null>(null);
  const loadedFor = useRef<string | null>(null);

  const projectId = project?.id ?? null;
  const versions = loaded && loaded.projectId === projectId ? loaded.list : null;
  const reload = useCallback(async () => {
    if (!projectId) return;
    try {
      const list = await versionsApi.listVersions(projectId);
      if (loadedFor.current !== projectId) return;
      setLoaded({ projectId, list });
      setFailed(false);
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      if (loadedFor.current === projectId) setFailed(true);
    }
  }, [projectId]);

  // Open: load now, and again on every change of the project (a little after, to take several).
  useEffect(() => {
    if (!open || !projectId) return;
    loadedFor.current = projectId;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = (delay = 300) => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), delay);
    };
    soon(0);
    const stopRemote = onProjectChanged((changed) => {
      if (changed === projectId) soon();
    });
    const stopOwn = onSaveDone(() => soon());
    return () => {
      clearTimeout(timer);
      stopRemote();
      stopOwn();
      loadedFor.current = null;
    };
  }, [open, projectId, reload]);

  if (!project) return null;
  const canEdit = project.role === 'owner' || project.role === 'editor';
  // An archived project is read-only: its versions can be saved and starred, not restored.
  const canRestore = canEdit && !project.archived;

  const fail = (title: string, error: unknown) => {
    if (!(error instanceof ApiError)) console.error(error);
    toast.error(title, {
      description: error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
    });
  };

  const saveNow = async () => {
    setSaving(true);
    try {
      const version = await versionsApi.saveVersion(project.id);
      toast.success(`Saved as v${version.number}`);
      void reload();
    } catch (error) {
      fail("Couldn't save a version", error);
    } finally {
      setSaving(false);
    }
  };

  const star = async (version: VersionSummary) => {
    // At once on screen; put back if the server says no.
    const flip = (starred: boolean) =>
      setLoaded((now) =>
        now
          ? {
              ...now,
              list: now.list.map((item) => (item.id === version.id ? { ...item, starred } : item)),
            }
          : now,
      );
    flip(!version.starred);
    try {
      await versionsApi.starVersion(version.id, !version.starred);
    } catch (error) {
      flip(version.starred);
      fail("Couldn't change the star", error);
    }
  };

  const restore = async (id: string, number: number) => {
    setRestoring(true);
    try {
      const result = await versionsApi.restoreVersion(id);
      toast.success(`Restored v${number}`, {
        description:
          result.savedAs !== null
            ? `What was there is kept as v${result.savedAs}.`
            : 'What was there is already a version.',
      });
      setAsking(null);
      setViewing(null);
      // This tab isn't told of its own change: load what the restore changed here.
      const store = useAppStore.getState();
      void store.refreshTasks();
      void store.refreshEvents();
      void store.refreshProjects();
      void reload();
    } catch (error) {
      fail(`Couldn't restore v${number}`, error);
    } finally {
      setRestoring(false);
    }
  };

  /** Restore asks first, in a dialog (the panel and a preview close for it). */
  const ask = (version: VersionSummary) => {
    setOpen(false);
    setViewing(null);
    setAsking(version);
  };

  /** A new project of yours from the version; this one stays as it is. Opens the new one. */
  const copy = async (version: VersionSummary) => {
    setCopying(true);
    try {
      const made = await versionsApi.copyVersion(version.id);
      setAsking(null);
      toast.success(`Created “${made.name}”`, {
        description: `A new project of yours, from v${version.number}. “${project.name}” is unchanged.`,
      });
      const store = useAppStore.getState();
      await store.loadProjectsNow();
      store.selectProject(made.id);
    } catch (error) {
      fail("Couldn't create the project", error);
    } finally {
      setCopying(false);
    }
  };

  const view = async (version: VersionSummary) => {
    try {
      setViewing(await versionsApi.getVersion(version.id));
      setOpen(false);
    } catch (error) {
      fail(`Couldn't open v${version.number}`, error);
    }
  };

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
        }}
        align="start"
        className="w-[24rem] max-w-[calc(100vw-2rem)]"
        trigger={
          <button type="button" className="btn shrink-0 btn-secondary btn-sm">
            <HistoryIcon />
            History
          </button>
        }
      >
        <div className="flex flex-col gap-3">
          <div>
            <h2 className="text-body font-semibold text-ink">Version history</h2>
            <p className="text-caption text-ink-muted">
              Saved automatically as “{project.name}” changes.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              className="btn border-accent font-semibold text-accent-strong btn-secondary btn-block"
              disabled={saving}
              onClick={() => void saveNow()}
            >
              {saving ? 'Saving…' : 'Save a version now'}
            </button>
          )}
          {failed && versions === null ? (
            <p className="text-body text-danger">
              Couldn't load the versions.{' '}
              <button type="button" className="underline" onClick={() => void reload()}>
                Try again
              </button>
            </p>
          ) : versions === null ? (
            <p className="text-body text-ink-muted">Loading…</p>
          ) : (
            <ol
              aria-label="Versions"
              className="-mx-1 max-h-[min(26rem,60vh)] overflow-y-auto px-1"
            >
              {versions.map((version) => (
                <li
                  key={version.id}
                  data-version={version.number}
                  className="border-b border-line py-2 last:border-b-0"
                >
                  <div className="flex items-center gap-2">
                    {canEdit ? (
                      <button
                        type="button"
                        aria-label={version.starred ? 'Unstar' : 'Star'}
                        aria-pressed={version.starred}
                        className={`btn shrink-0 btn-sm btn-ghost btn-icon ${version.starred ? 'text-warning' : 'text-ink-muted'}`}
                        onClick={() => void star(version)}
                      >
                        <StarIcon filled={version.starred} />
                      </button>
                    ) : (
                      <span
                        className={`grid size-8 shrink-0 place-items-center ${version.starred ? 'text-warning' : 'text-line-strong'}`}
                        aria-label={version.starred ? 'Starred' : undefined}
                      >
                        <StarIcon filled={version.starred} />
                      </span>
                    )}
                    <span className="w-8 shrink-0 text-caption text-ink-muted tabular-nums">
                      v{version.number}
                    </span>
                    <Tooltip
                      content={`${fullWhen.format(new Date(version.createdAt))} · ${version.tasks} tasks, ${version.events} events`}
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-body text-accent-strong tabular-nums">
                          {when.format(new Date(version.createdAt))}
                        </span>
                        <span className="truncate text-caption text-ink-muted">
                          {kindOf(version)}
                        </span>
                      </span>
                    </Tooltip>
                    {canRestore && (
                      <button
                        type="button"
                        className="btn shrink-0 btn-secondary btn-sm"
                        onClick={() => ask(version)}
                      >
                        Restore
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn shrink-0 btn-sm btn-ghost"
                      onClick={() => void view(version)}
                    >
                      View
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {!canEdit && (
            <p className="text-caption text-ink-muted">
              You can view this project: editors and owners can save and restore versions.
            </p>
          )}
        </div>
      </Popover>
      <Modal
        open={viewing !== null}
        onOpenChange={(next) => {
          if (!next && !restoring) setViewing(null);
        }}
        title={
          viewing ? `v${viewing.number} · ${fullWhen.format(new Date(viewing.createdAt))}` : ''
        }
        description={
          viewing &&
          `“${(viewing.content as unknown as VersionContent).project.name}”, ${kindOf(viewing)}: ${viewing.tasks} tasks, ${viewing.events} events. This is a look only: nothing changes until you restore it.`
        }
        size="lg"
        footer={
          viewing && (
            <>
              <Modal.Close asChild>
                <button type="button" className="btn btn-secondary" disabled={restoring}>
                  Close
                </button>
              </Modal.Close>
              {canRestore && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={restoring}
                  onClick={() => ask(viewing)}
                >
                  Restore v{viewing.number}
                </button>
              )}
            </>
          )
        }
      >
        {viewing && <VersionPreview content={viewing.content as unknown as VersionContent} />}
      </Modal>
      <Modal
        open={asking !== null}
        onOpenChange={(next) => {
          if (!next && !restoring && !copying) setAsking(null);
        }}
        title={asking ? `Restore version ${asking.number}?` : ''}
        size="sm"
        hideClose
      >
        {asking && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 text-body text-ink-muted">
              <p>
                The chart goes back to how it was in this version. The state you have now is saved
                as a version first, so you can undo this.
              </p>
              <p>
                Everything newer than this version is removed. Starred and manually saved versions
                are kept.
              </p>
            </div>
            <button
              type="button"
              className="btn border-accent font-semibold text-accent-strong btn-secondary btn-block"
              disabled={restoring || copying}
              onClick={() => void copy(asking)}
            >
              {copying ? 'Creating…' : 'Create a new project from this version'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <Modal.Close asChild>
                <button type="button" className="btn btn-secondary" disabled={restoring || copying}>
                  Cancel
                </button>
              </Modal.Close>
              <button
                type="button"
                className="btn btn-primary"
                disabled={restoring || copying}
                onClick={() => void restore(asking.id, asking.number)}
              >
                {restoring ? 'Restoring…' : 'Continue'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
