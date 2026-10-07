import { useEffect, useState } from 'react';
import Dropdown from '../../components/ui/Dropdown';
import { Input } from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Tooltip from '../../components/ui/Tooltip';
import { useAppStore } from '../../store/app-store';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const formatDate = (iso: string) => dateFormat.format(new Date(iso));

const iconProps = {
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  className: 'size-4 shrink-0',
};

// Icons inside .btn are sized by "svg { width: 1em }" in buttons.css, which beats a plain size
// class, so the icon buttons here would render at the button's text size (about 11.5px in btn-sm).
// This is 1.5 times that, forced with "!" so the button rule can't shrink it.
const buttonIconProps = { ...iconProps, className: 'size-[1.08rem]! shrink-0' };

const CheckIcon = () => (
  <svg {...iconProps}>
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
);

const ArchiveIcon = () => (
  <svg {...buttonIconProps}>
    <path d="M2.5 3.5h11v3h-11zM3.5 6.5v6h9v-6M6.5 9h3" />
  </svg>
);

const ReopenIcon = () => (
  <svg {...buttonIconProps}>
    <path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" />
  </svg>
);

const TrashIcon = () => (
  <svg {...buttonIconProps}>
    <path d="M2.5 4h11M6 4V2.5h4V4M4 4l.6 9h6.8l.6-9M6.8 6.5v4M9.2 6.5v4" />
  </svg>
);

const ChevronDownIcon = () => (
  <svg {...iconProps}>
    <path d="M4 6l4 4 4-4" />
  </svg>
);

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

  const label = loading
    ? 'Loading…'
    : selected
      ? selected.name
      : projects.length === 0
        ? 'No projects yet'
        : 'Select project';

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
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
          <ChevronDownIcon />
        </button>
      }
    >
      <Dropdown.Label>Switch project</Dropdown.Label>
      {projects.map((project) => (
        <Dropdown.Item
          key={project.id}
          icon={project.id === selectedProjectId ? <CheckIcon /> : <span className="size-4" />}
          shortcut={formatDate(project.createdAt)}
          onSelect={() => useAppStore.getState().selectProject(project.id)}
        >
          <span className="truncate">{project.name}</span>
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
    detail: 'will be marked as archived. You can reopen it later.',
    button: 'Archive',
    busy: 'Saving…',
    tone: 'btn-primary',
  },
  reopen: {
    title: 'Reopen project?',
    detail: 'will become active again.',
    button: 'Reopen',
    busy: 'Saving…',
    tone: 'btn-primary',
  },
  delete: {
    title: 'Delete project?',
    detail: 'will be permanently deleted. This can’t be undone.',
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
  const projects = useAppStore((state) => state.projects);
  const selected = useAppStore((state) =>
    state.projects.find((project) => project.id === state.selectedProjectId),
  );
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState<Confirming | null>(null);

  useEffect(() => {
    void useAppStore.getState().fetchProjects();
  }, []);

  const trimmed = name.trim();
  const loading = status === 'idle' || status === 'loading';
  const busy = archiving || deleting;
  const canCreate = trimmed.length > 0 && !creating && !loading && !busy;
  const canChange = Boolean(selected) && !busy && !creating && !loading;
  const archiveLabel = !selected
    ? 'Select a project first'
    : archiving
      ? 'Saving…'
      : selected.archived
        ? 'Reopen project'
        : 'Archive project';
  const deleteLabel = !selected
    ? 'Select a project first'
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

  const submit = async () => {
    if (!canCreate) return;
    if (await useAppStore.getState().createProject(trimmed)) setName('');
  };

  const copy = confirming ? CONFIRM_COPY[confirming.action] : CONFIRM_COPY.archive;

  return (
    <section
      aria-labelledby="projects-heading"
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
            {creating ? 'Creating…' : 'Create Project'}
          </button>
          <Tooltip content={archiveLabel}>
            <span className="inline-flex justify-self-start">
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
        </div>
      </form>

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
