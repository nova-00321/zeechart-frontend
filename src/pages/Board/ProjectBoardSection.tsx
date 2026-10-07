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

const CheckIcon = () => (
  <svg {...iconProps}>
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
);

const ArchiveIcon = () => (
  <svg {...iconProps}>
    <path d="M2.5 3.5h11v3h-11zM3.5 6.5v6h9v-6M6.5 9h3" />
  </svg>
);

const ReopenIcon = () => (
  <svg {...iconProps}>
    <path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" />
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

export default function ProjectBoardSection() {
  const status = useAppStore((state) => state.status);
  const creating = useAppStore((state) => state.creating);
  const archiving = useAppStore((state) => state.archiving);
  const projects = useAppStore((state) => state.projects);
  const selected = useAppStore((state) =>
    state.projects.find((project) => project.id === state.selectedProjectId),
  );
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState<'archive' | 'reopen' | null>(null);

  useEffect(() => {
    void useAppStore.getState().fetchProjects();
  }, []);

  const trimmed = name.trim();
  const loading = status === 'idle' || status === 'loading';
  const canCreate = trimmed.length > 0 && !creating && !loading;
  const canArchive = Boolean(selected) && !archiving && !creating && !loading;
  const archiveLabel = !selected
    ? 'Select a project first'
    : archiving
      ? 'Saving…'
      : selected.archived
        ? 'Reopen project'
        : 'Archive project';

  const confirmChange = async () => {
    if (!selected || !confirming) return;
    const { archiveProject, reopenProject } = useAppStore.getState();
    await (confirming === 'archive' ? archiveProject(selected.id) : reopenProject(selected.id));
    setConfirming(null);
  };

  const submit = async () => {
    if (!canCreate) return;
    if (await useAppStore.getState().createProject(trimmed)) setName('');
  };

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
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 @md:flex">
          <span aria-hidden className="@md:hidden" />
          <button type="submit" disabled={!canCreate} className="btn btn-primary">
            {creating ? 'Creating…' : 'Create Project'}
          </button>
          <Tooltip content={archiveLabel}>
            <span className="inline-flex justify-self-start">
              <button
                type="button"
                disabled={!canArchive}
                aria-label={archiveLabel}
                className="btn btn-secondary btn-sm btn-icon"
                onClick={() => selected && setConfirming(selected.archived ? 'reopen' : 'archive')}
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
        onOpenChange={(open) => !open && !archiving && setConfirming(null)}
        size="sm"
        title={confirming === 'reopen' ? 'Reopen project?' : 'Archive project?'}
        description={
          confirming === 'reopen' ? (
            <>
              <strong className="font-semibold text-ink">{selected?.name}</strong> will become
              active again.
            </>
          ) : (
            <>
              <strong className="font-semibold text-ink">{selected?.name}</strong> will be marked as
              archived. You can reopen it later.
            </>
          )
        }
        footer={
          <>
            <Modal.Close asChild>
              <button type="button" className="btn btn-secondary" disabled={archiving}>
                Cancel
              </button>
            </Modal.Close>
            <button
              type="button"
              className="btn btn-primary"
              disabled={archiving}
              onClick={() => void confirmChange()}
            >
              {archiving ? 'Saving…' : confirming === 'reopen' ? 'Reopen' : 'Archive'}
            </button>
          </>
        }
      />
    </section>
  );
}
