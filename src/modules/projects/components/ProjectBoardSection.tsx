import { useEffect, useState } from 'react';
import Dropdown from '../../../shared/ui/components/Dropdown';
import Input from '../../../shared/ui/components/Input';
import Modal from '../../../shared/ui/components/Modal';
import Tooltip from '../../../shared/ui/components/Tooltip';
import type { Project } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import {
  ArchiveIcon,
  CheckIcon,
  ChevronDownIcon,
  EditIcon,
  ReopenIcon,
  TrashIcon,
} from '../../../shared/icons/icons';
import { dayFormat } from '../../../shared/utils/date-format';

// The project bar above the board: pick the project to show, make a new one, and for the selected
// one rename, archive or reopen, and delete it. Only an owner may do the last three (the server
// checks too), so the buttons say why when someone else can't. Each opens a dialog first: the new
// name, or a confirmation. The list loads when the board opens.

const formatDate = (iso: string) => dayFormat.format(new Date(iso));

/** A project's name, and for one someone else invited you to, who ("Launch invited from Olive"). */
function ProjectName({ project }: { project: Project }) {
  return (
    <span className="min-w-0 flex-1 truncate text-left">
      {project.name}
      {project.addedBy && (
        <span className="font-normal text-ink-muted"> invited from {project.addedBy.name}</span>
      )}
    </span>
  );
}

function ProjectPicker({ loading, failed }: { loading: boolean; failed: boolean }) {
  const projects = useAppStore((state) => state.projects);
  const selectedProjectId = useAppStore((state) => state.selectedProjectId);
  const selected = projects.find((project) => project.id === selectedProjectId);

  if (failed) {
    return (
      <button
        type="button"
        className="btn text-center btn-secondary btn-block @md:[--btn-w:12rem]"
        onClick={() => void useAppStore.getState().fetchProjects()}
      >
        Retry loading
      </button>
    );
  }

  const label = loading ? 'Loading…' : projects.length === 0 ? 'No projects yet' : 'Select project';

  return (
    <Dropdown
      align="start"
      className="max-w-[calc(100vw-1rem)] min-w-64"
      trigger={
        <button
          type="button"
          disabled={loading || projects.length === 0}
          className="btn btn-secondary btn-block @md:[--btn-w:12rem]"
        >
          <span className="sr-only">Project: </span>
          {selected && !loading ? (
            <>
              <ProjectName project={selected} />
              {/* Its status, beside the name: an archived project is read-only for everyone. */}
              {selected.archived && (
                <span
                  className="badge shrink-0 badge-sm badge-warning"
                  title="Archived: read-only until an owner reopens it"
                >
                  Archived
                </span>
              )}
            </>
          ) : (
            <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          )}
          <ChevronDownIcon />
        </button>
      }
    >
      <Dropdown.Label>Switch project</Dropdown.Label>
      {projects.map((project) => (
        <Dropdown.Item
          key={project.id}
          icon={
            project.id === selectedProjectId ? (
              <CheckIcon />
            ) : (
              <span aria-hidden className="inline-block size-[1.5em] shrink-0" />
            )
          }
          shortcut={formatDate(project.createdAt)}
          onSelect={() => useAppStore.getState().selectProject(project.id)}
        >
          <ProjectName project={project} />
          {project.archived && <span className="badge badge-sm badge-neutral">Archived</span>}
        </Dropdown.Item>
      ))}
    </Dropdown>
  );
}

type ConfirmAction = 'archive' | 'reopen' | 'delete';

/** What the confirmation dialog is about. The name is kept here because deleting removes the
 * project from the store while the dialog is still on screen. */
interface Confirming {
  action: ConfirmAction;
  id: string;
  name: string;
}

const CONFIRM_COPY: Record<
  ConfirmAction,
  { title: string; detail: string; button: string; busy: string; tone: string }
> = {
  archive: {
    title: 'Archive project?',
    detail:
      'becomes read-only for everyone: no one can change its tasks or events until it is reopened.',
    button: 'Archive',
    busy: 'Saving…',
    tone: 'btn-primary',
  },
  reopen: {
    title: 'Reopen project?',
    detail: 'becomes active again: members with edit rights can change it.',
    button: 'Reopen',
    busy: 'Saving…',
    tone: 'btn-primary',
  },
  delete: {
    title: 'Delete project?',
    detail: 'and all of its tasks will be permanently deleted. This can’t be undone.',
    button: 'Delete',
    busy: 'Deleting…',
    tone: 'btn-danger',
  },
};

export default function ProjectBoardSection() {
  const status = useAppStore((state) => state.status);
  const creating = useAppStore((state) => state.creating);
  const archiving = useAppStore((state) => state.archiving);
  const deleting = useAppStore((state) => state.deleting);
  const renaming = useAppStore((state) => state.renaming);
  const projects = useAppStore((state) => state.projects);
  const selected = useAppStore((state) =>
    state.projects.find((project) => project.id === state.selectedProjectId),
  );
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState<Confirming | null>(null);
  // The rename dialog: which project, and the name being typed.
  const [rename, setRename] = useState<{ id: string; name: string; draft: string } | null>(null);

  useEffect(() => {
    void useAppStore.getState().fetchProjects();
  }, []);

  const trimmed = name.trim();
  const loading = status === 'idle' || status === 'loading';
  const busy = archiving || deleting || renaming;
  const canCreate = trimmed.length > 0 && !creating && !loading && !busy;
  // Only an owner archives, reopens or deletes a project (the server checks too).
  const owner = selected?.role === 'owner';
  const canChange = Boolean(selected) && owner && !busy && !creating && !loading;
  const notOwner = 'Only an owner of this project can do this';
  const archiveLabel = !selected
    ? 'Select a project first'
    : !owner
      ? notOwner
      : archiving
        ? 'Saving…'
        : selected.archived
          ? 'Reopen project'
          : 'Archive project';
  const renameLabel = !selected
    ? 'Select a project first'
    : !owner
      ? notOwner
      : renaming
        ? 'Saving…'
        : 'Rename project';
  const deleteLabel = !selected
    ? 'Select a project first'
    : !owner
      ? notOwner
      : deleting
        ? 'Deleting…'
        : 'Delete project';

  const ask = (action: ConfirmAction) => {
    if (selected) setConfirming({ action, id: selected.id, name: selected.name });
  };

  const confirmChange = async () => {
    if (!confirming) return;
    const { archiveProject, reopenProject, deleteProject } = useAppStore.getState();
    const run =
      confirming.action === 'delete'
        ? deleteProject
        : confirming.action === 'archive'
          ? archiveProject
          : reopenProject;
    await run(confirming.id);
    // Success or failure, the result is shown as a toast; the dialog has done its job.
    setConfirming(null);
  };

  const renamed = rename?.draft.trim() ?? '';
  const canRename = rename !== null && renamed.length > 0 && renamed !== rename.name && !renaming;
  const saveRename = async () => {
    if (!rename || !canRename) return;
    // Closed when it worked; on a failure (name taken...) it stays open to try another name.
    if (await useAppStore.getState().renameProject(rename.id, renamed)) setRename(null);
  };

  const submit = async () => {
    if (!canCreate) return;
    if (await useAppStore.getState().createProject(trimmed)) setName('');
  };

  const copy = confirming ? CONFIRM_COPY[confirming.action] : CONFIRM_COPY.archive;

  return (
    <section
      aria-labelledby="projects-heading"
      // Live cursors point at this card on every screen (live-sync/cursor-anchors.ts).
      data-cursor-anchor="card:projects"
      aria-busy={loading}
      className="@container flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-card px-card-x py-card-y shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="projects-heading" className="text-lead text-ink">
          Projects
        </h2>
        <p className="text-sm text-ink/70">total {projects.length}</p>
      </div>

      <form
        className="flex flex-col gap-2 @md:flex-row @md:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <ProjectPicker loading={loading} failed={status === 'error'} />
        <div className="min-w-0 @md:w-4/5">
          <Input
            aria-label="Project name"
            placeholder="New project name"
            value={name}
            maxLength={255}
            autoComplete="off"
            required
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        {/* Create is centered. Delete sits just left of it and archive just right of it, each
            pushed against Create, so the two icon buttons mirror each other. */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 @md:flex">
          <Tooltip content={deleteLabel}>
            <span className="inline-flex justify-self-end">
              <button
                type="button"
                disabled={!canChange}
                aria-label={deleteLabel}
                className="btn text-danger btn-secondary btn-sm btn-icon"
                onClick={() => ask('delete')}
              >
                <TrashIcon />
              </button>
            </span>
          </Tooltip>
          <button type="submit" disabled={!canCreate} className="btn btn-primary">
            {/* A narrow card (the board's 20–30% column, #103) has no room for "Create Project" or
                "Creating…" next to the three icon buttons: the short label keeps the row inside
                the card (while creating it is disabled, so it shows dimmed). 14.5rem: the full
                row measures 225px wide, plus a few px for font differences. */}
            <span className="@min-[14.5rem]:hidden">Create</span>
            <span className="hidden @min-[14.5rem]:inline">
              {creating ? 'Creating…' : 'Create Project'}
            </span>
          </button>
          <span className="inline-flex gap-2 justify-self-start">
            <Tooltip content={archiveLabel}>
              <span className="inline-flex">
                <button
                  type="button"
                  disabled={!canChange}
                  aria-label={archiveLabel}
                  className="btn btn-secondary btn-sm btn-icon"
                  onClick={() => selected && ask(selected.archived ? 'reopen' : 'archive')}
                >
                  {selected?.archived ? <ReopenIcon /> : <ArchiveIcon />}
                </button>
              </span>
            </Tooltip>
            <Tooltip content={renameLabel}>
              <span className="inline-flex">
                <button
                  type="button"
                  disabled={!canChange}
                  aria-label={renameLabel}
                  className="btn btn-secondary btn-sm btn-icon"
                  onClick={() =>
                    selected &&
                    setRename({ id: selected.id, name: selected.name, draft: selected.name })
                  }
                >
                  <EditIcon />
                </button>
              </span>
            </Tooltip>
          </span>
        </div>
      </form>

      <Modal
        open={rename !== null}
        // Don't let Esc or a click outside close it while it saves.
        onOpenChange={(open) => !open && !renaming && setRename(null)}
        size="sm"
        title="Rename project"
        footer={
          <>
            <Modal.Close asChild>
              <button type="button" className="btn btn-secondary" disabled={renaming}>
                Cancel
              </button>
            </Modal.Close>
            <button
              type="submit"
              form="rename-project-form"
              className="btn btn-primary"
              disabled={!canRename}
            >
              {renaming ? 'Saving…' : 'Rename'}
            </button>
          </>
        }
      >
        <form
          id="rename-project-form"
          onSubmit={(event) => {
            event.preventDefault();
            void saveRename();
          }}
        >
          <Input
            aria-label="New project name"
            value={rename?.draft ?? ''}
            maxLength={255}
            autoComplete="off"
            autoFocus
            disabled={renaming}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) =>
              setRename((current) => current && { ...current, draft: event.target.value })
            }
          />
        </form>
      </Modal>

      <Modal
        open={confirming !== null}
        // Don't let Esc or a click outside close it while the request is running.
        onOpenChange={(open) => !open && !busy && setConfirming(null)}
        size="sm"
        title={copy.title}
        description={
          <>
            <strong className="font-semibold text-ink">{confirming?.name}</strong> {copy.detail}
          </>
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
              className={`btn ${copy.tone}`}
              disabled={busy}
              onClick={() => void confirmChange()}
            >
              {busy ? copy.busy : copy.button}
            </button>
          </>
        }
      />
    </section>
  );
}
