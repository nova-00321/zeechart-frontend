import { useEffect, useState } from 'react';
import { onSaveDone } from '../../api/client';
import type { Version, VersionSummary } from '../../api/types';
import { HistoryIcon } from '../../components/icons/icons';
import Modal from '../../components/ui/Modal';
import Popover from '../../components/ui/Popover';
import Tooltip from '../../components/ui/Tooltip';
import { useAppStore } from '../../store/app-store';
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
  const projectId = project?.id ?? null;
  // The list is shown only while the project it was loaded for is on screen.
  const versions = useAppStore((state) =>
    state.versionsOf !== null && state.versionsOf === projectId ? state.versions : null,
  );
  const failed = useAppStore((state) => state.versionsFailed);
  const saving = useAppStore((state) => state.savingVersion);
  const restoring = useAppStore((state) => state.restoringVersion);
  const copying = useAppStore((state) => state.copyingVersion);
  const fetchVersions = useAppStore((state) => state.fetchVersions);
  const saveVersion = useAppStore((state) => state.saveVersion);
  const starVersion = useAppStore((state) => state.starVersion);
  const restoreVersion = useAppStore((state) => state.restoreVersion);
  const copyVersion = useAppStore((state) => state.copyVersion);
  const openVersion = useAppStore((state) => state.openVersion);
  const [open, setOpen] = useState(false);
  // The version Restore asks about (a dialog), and the one being looked at.
  const [asking, setAsking] = useState<VersionSummary | null>(null);
  const [viewing, setViewing] = useState<Version | null>(null);

  // Open: load now, and again on every change of the project (a little after, to take several).
  useEffect(() => {
    if (!open || !projectId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = (delay = 300) => {
      clearTimeout(timer);
      timer = setTimeout(() => void fetchVersions(projectId), delay);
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
    };
  }, [open, projectId, fetchVersions]);

  if (!project) return null;
  const canEdit = project.role === 'owner' || project.role === 'editor';
  // An archived project is read-only: its versions can be saved and starred, not restored.
  const canRestore = canEdit && !project.archived;

  const restore = async (version: Pick<VersionSummary, 'id' | 'number'>) => {
    if (!(await restoreVersion(project.id, version))) return;
    setAsking(null);
    setViewing(null);
  };

  /** Restore asks first, in a dialog (the panel and a preview close for it). */
  const ask = (version: VersionSummary) => {
    setOpen(false);
    setViewing(null);
    setAsking(version);
  };

  /** A new project of yours from the version; this one stays as it is. Opens the new one. */
  const copy = async (version: VersionSummary) => {
    if (await copyVersion(version, project.name)) setAsking(null);
  };

  const view = async (version: VersionSummary) => {
    const opened = await openVersion(version);
    if (!opened) return;
    setViewing(opened);
    setOpen(false);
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
              onClick={() => void saveVersion(project.id)}
            >
              {saving ? 'Saving…' : 'Save a version now'}
            </button>
          )}
          {failed && versions === null ? (
            <p className="text-body text-danger">
              Couldn't load the versions.{' '}
              <button
                type="button"
                className="underline"
                onClick={() => void fetchVersions(project.id)}
              >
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
                        onClick={() => void starVersion(version)}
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
                onClick={() => void restore(asking)}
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
