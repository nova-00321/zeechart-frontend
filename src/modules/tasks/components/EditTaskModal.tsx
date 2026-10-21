import { DAY_MS } from '../../../shared/utils/date';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { versionOf, withBaseVersions } from '../../../shared/api/core/row-versions';
import type { TaskPriority, TaskType } from '../lib/task-options';
import type { Dependency, DependencyType, Task } from '../../../shared/api/types';
import { addDaysIso, toIsoDate } from '../../../shared/utils/date';
import ColorPalette from '../../../shared/ui/ColorPalette';
import DatePicker from '../../../shared/ui/DatePicker';
import Input from '../../../shared/ui/Input';
import Modal from '../../../shared/ui/Modal';
import Popover from '../../../shared/ui/Popover';
import Select from '../../../shared/ui/Select';
import { canEditProject, useAppStore } from '../../../shared/store/app-store';
import { TASK_COLORS } from '../../../shared/theme/task-colors';
import { CloseIcon, MinusIcon, PlusIcon } from '../../../shared/icons/icons';
import { DeleteTasksDialog } from './TaskDialogs';
import { parseDay } from '../../../shared/utils/date';

// Edits one task: name, color, dates, priority, type, progress, parent group, the tasks it follows
// (its dependencies) and notes. The form is mounted only while the dialog is open, so it starts from
// the task's saved values. Nothing is saved until "Save Changes", which sends only what changed:
// the type first (it decides the dates a milestone may have), then the group, then the fields, then
// the links; it stops at the first failure (a toast or the message under the links says why).

const PRIORITIES: { value: TaskPriority; label: string; on: string }[] = [
  { value: 'low', label: 'Low', on: 'border-line-strong bg-field text-ink' },
  { value: 'medium', label: 'Med', on: 'border-warning-line bg-warning-soft text-warning' },
  { value: 'high', label: 'High', on: 'border-danger-line bg-danger-soft text-danger' },
];

const TYPES: { value: TaskType; label: string; icon: ReactNode }[] = [
  { value: 'task', label: 'Task', icon: <span className="h-0.5 w-3.5 rounded-full bg-current" /> },
  {
    value: 'milestone',
    label: 'Milestone',
    icon: <span className="size-2.5 rotate-45 rounded-[2px] bg-current" />,
  },
  {
    value: 'group',
    label: 'Group',
    icon: <span className="h-1.5 w-3.5 rounded-t-sm border-x-2 border-t-2 border-current" />,
  },
];

const LINK_TYPES: DependencyType[] = ['FS', 'SS', 'FF', 'SF'];
const LINK_NAMES: Record<DependencyType, string> = {
  FS: 'finish to start',
  SS: 'start to start',
  FF: 'finish to finish',
  SF: 'start to finish',
};
const MAX_LAG = 365;

/** A link into this task as edited here: `id` is missing for one added in this dialog. */
interface LinkDraft {
  id?: string;
  fromTaskId: string;
  type: DependencyType;
  lagDays: number;
}

const toDraft = (link: Dependency): LinkDraft => ({
  id: link.id,
  fromTaskId: link.fromTaskId,
  type: link.type as DependencyType,
  lagDays: link.lagDays,
});

/** A small labelled block, the way the dialog's fields are titled. */
function Labelled({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="field-label">{label}</span>
      {children}
    </div>
  );
}

/** A choice of one, drawn as a row of pill buttons. */
function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  pressed,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  /** Classes for the chosen option. */
  pressed: (value: T) => string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-label font-semibold transition-colors ${
              on
                ? pressed(option.value)
                : 'border-transparent bg-field text-ink-muted hover:text-ink'
            }`}
            onClick={() => onChange(option.value)}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default function EditTaskModal({ task, onClose }: { task: Task; onClose: () => void }) {
  const tasks = useAppStore((state) => state.tasks);
  const dependencies = useAppStore((state) => state.dependencies);

  // The task as it was when the dialog opened: what the edit is compared with, and the version it is
  // based on. Live updates change the `task` prop meanwhile; they must not count as edits of this
  // dialog (Save would write them back over the other person's change).
  const [opened] = useState(() => ({ ...task, version: versionOf(task.id) ?? task.version }));
  const [name, setName] = useState(task.name);
  const [color, setColor] = useState(task.color);
  const [colorOpen, setColorOpen] = useState(false);
  const [start, setStart] = useState<Date | undefined>(parseDay(task.startDate));
  const [end, setEnd] = useState<Date | undefined>(parseDay(task.endDate));
  const [priority, setPriority] = useState(task.priority as TaskPriority);
  const [type, setType] = useState(task.type as TaskType);
  const [progress, setProgress] = useState(String(task.progress));
  const [parentId, setParentId] = useState<string>(task.parentId ?? '');
  const [notes, setNotes] = useState(task.description ?? '');
  // The links as saved: taken when the dialog opens, and kept up to date as a save goes through
  // them (a save that stops half way, then is tried again, does not repeat what was done).
  const [initialLinks, setInitialLinks] = useState<LinkDraft[]>(() =>
    dependencies.filter((link) => link.toTaskId === task.id).map(toDraft),
  );
  const [links, setLinks] = useState<LinkDraft[]>(initialLinks);
  const [saving, setSaving] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const byId = useMemo(() => new Map(tasks.map((item) => [item.id, item])), [tasks]);
  const hasChildren = tasks.some((item) => item.parentId === task.id);
  // The task and everything inside it: none of them can be its group.
  const inside = useMemo(() => {
    const ids = new Set([task.id]);
    for (let grew = true; grew;) {
      grew = false;
      for (const item of tasks) {
        if (item.parentId && ids.has(item.parentId) && !ids.has(item.id)) {
          ids.add(item.id);
          grew = true;
        }
      }
    }
    return ids;
  }, [tasks, task.id]);
  // What it can go into: a group, or a plain task (which then becomes a group, as when a row is
  // dropped onto it). Not a milestone, which holds no tasks. Listed in the chart's order, indented
  // by level.
  const parents = useMemo(() => {
    const list: { value: string; label: string }[] = [];
    const walk = (parentId: string | null, depth: number) =>
      tasks
        .filter((item) => item.parentId === parentId)
        .sort((a, b) => a.order - b.order)
        .forEach((item) => {
          if (inside.has(item.id)) return;
          if (item.type !== 'milestone') {
            list.push({ value: item.id, label: `${'   '.repeat(depth)}${item.name}` });
          }
          walk(item.id, depth + 1);
        });
    walk(null, 0);
    return list;
  }, [tasks, inside]);
  const becomesGroup = byId.get(parentId)?.type === 'task';
  const linkable = tasks.filter(
    (item) => !inside.has(item.id) && !links.some((link) => link.fromTaskId === item.id),
  );

  const trimmed = name.trim();
  const percent = Number(progress);
  const progressOk = progress !== '' && Number.isInteger(percent) && percent >= 0 && percent <= 100;
  const isMilestone = type === 'milestone';
  const startIso = start ? toIsoDate(start) : '';
  // A milestone is one day: its end is its start.
  // A group with tasks spans them: it can be moved (a new start), but its length stays.
  const fitted = type === 'group' && hasChildren;
  const span = Math.round(
    (parseDay(opened.endDate).getTime() - parseDay(opened.startDate).getTime()) / DAY_MS,
  );
  const endIso = isMilestone
    ? startIso
    : fitted && startIso
      ? addDaysIso(startIso, span)
      : end
        ? toIsoDate(end)
        : '';
  const datesOk = Boolean(startIso && endIso) && endIso >= startIso;

  const fieldPatch = () => {
    const patch: Parameters<ReturnType<typeof useAppStore.getState>['updateTask']>[1] = {};
    if (trimmed !== opened.name) patch.name = trimmed;
    if (color !== opened.color) patch.color = color;
    if (startIso !== opened.startDate.slice(0, 10)) patch.startDate = startIso;
    if (endIso !== opened.endDate.slice(0, 10)) patch.endDate = endIso;
    if (priority !== opened.priority) patch.priority = priority;
    if (percent !== opened.progress) patch.progress = percent;
    if (notes.trim() !== (opened.description ?? '')) patch.description = notes.trim();
    return patch;
  };
  const linksChanged =
    JSON.stringify(links.map((link) => [link.id, link.fromTaskId, link.type, link.lagDays])) !==
    JSON.stringify(initialLinks.map((link) => [link.id, link.fromTaskId, link.type, link.lagDays]));
  const changed =
    Object.keys(fieldPatch()).length > 0 ||
    type !== opened.type ||
    (parentId || null) !== opened.parentId ||
    linksChanged;
  const canSave = changed && trimmed.length > 0 && datesOk && progressOk && !saving;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setLinkError(null);
    const store = useAppStore.getState();
    // Saved as an edit of the version the dialog opened on (a change made since by someone else to
    // the same fields is caught: backend #21).
    // Made a viewer while it saves (the dialog closes then): the steps left would only be refused.
    const allowed = () => canEditProject(useAppStore.getState());
    const done = await withBaseVersions({ [task.id]: opened.version }, async () => {
      if (type !== opened.type && !(await store.changeTaskType(task.id, type))) return false;
      if (!allowed()) return false;
      const newParent = parentId || null;
      if (newParent !== opened.parentId) {
        // To the end of its new group (or of the top level).
        const level = useAppStore
          .getState()
          .tasks.filter((item) => item.parentId === newParent && item.id !== task.id).length;
        if (!(await store.moveTaskTo(task.id, newParent, level))) return false;
      }
      if (!allowed()) return false;
      const patch = fieldPatch();
      if (Object.keys(patch).length > 0 && !(await store.updateTask(task.id, patch))) return false;
      if (!allowed()) return false;
      // Links: the ones removed, then the ones changed, then the new ones. Each one done is noted
      // at once (saved: the base; added: its id), so a retry after a refusal only does the rest.
      let saved = initialLinks;
      let drafts = links;
      const note = () => {
        setInitialLinks(saved);
        setLinks(drafts);
      };
      for (const old of initialLinks) {
        if (links.some((link) => link.id === old.id)) continue;
        const message = await store.removeDependency(old.id!);
        if (message) return (note(), setLinkError(message), false);
        saved = saved.filter((item) => item.id !== old.id);
      }
      for (const [index, link] of links.entries()) {
        const old = initialLinks.find((item) => item.id === link.id);
        if (link.id && old && (old.type !== link.type || old.lagDays !== link.lagDays)) {
          const message = await store.updateDependency(link.id, {
            type: link.type,
            lagDays: link.lagDays,
          });
          if (message) return (note(), setLinkError(message), false);
          saved = saved.map((item) => (item.id === link.id ? { ...link } : item));
        }
        if (!link.id) {
          const message = await store.createDependency(
            link.fromTaskId,
            task.id,
            link.type,
            link.lagDays,
          );
          if (message) return (note(), setLinkError(message), false);
          const made = useAppStore
            .getState()
            .dependencies.find(
              (item) => item.fromTaskId === link.fromTaskId && item.toTaskId === task.id,
            );
          if (made) {
            const added = { ...link, id: made.id };
            saved = [...saved, added];
            drafts = drafts.map((item, at) => (at === index ? added : item));
          }
        }
      }
      note();
      return true;
    });
    // Links push tasks, groups refit: the stored dates are loaded, but not waited for (it waits for
    // every save of this tab, which may take a while).
    void useAppStore.getState().refreshTasks();
    setSaving(false);
    if (done) onClose();
  };

  const deleteTask = () => {
    if (hasChildren) {
      setConfirmDelete(true);
      return;
    }
    void useAppStore
      .getState()
      .deleteTasks([task.id])
      .then((deleted) => deleted && onClose());
  };

  const setLink = (index: number, change: Partial<LinkDraft>) =>
    setLinks((current) =>
      current.map((link, at) => (at === index ? { ...link, ...change } : link)),
    );

  return (
    <>
      <Modal
        open
        // Don't let Esc or a click outside close it while the request is running.
        onOpenChange={(open) => !open && !saving && onClose()}
        size="lg"
        title="Edit Task"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <button
              type="button"
              className="btn btn-secondary btn-pill"
              disabled={saving}
              onClick={deleteTask}
            >
              Delete Task
            </button>
            <button
              type="submit"
              form="edit-task-form"
              className="btn btn-primary btn-pill"
              disabled={!canSave}
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        }
      >
        <form
          id="edit-task-form"
          className="flex flex-col gap-4"
          onSubmit={(event) => void save(event)}
        >
          {/* Nothing edits while it saves: what was changed then would be lost (see note()). */}
          <fieldset disabled={saving} className="m-0 contents border-0 p-0">
            <div className="flex items-end gap-3">
              <Input
                label="Task name"
                size="sm"
                value={name}
                maxLength={255}
                autoComplete="off"
                required
                fieldClassName="min-w-0 flex-1"
                onChange={(event) => setName(event.target.value)}
              />
              <Labelled label="Color">
                <Popover
                  open={colorOpen}
                  onOpenChange={setColorOpen}
                  align="end"
                  trigger={
                    <button
                      type="button"
                      aria-label="Change color"
                      className="size-9 shrink-0 rounded-full border-2 border-card shadow-[0_0_0_1px_var(--color-line-strong)]"
                      style={{ backgroundColor: color }}
                    />
                  }
                >
                  <ColorPalette
                    label="Color"
                    colors={TASK_COLORS}
                    value={color}
                    onValueChange={(next) => {
                      setColor(next);
                      setColorOpen(false);
                    }}
                  />
                </Popover>
              </Labelled>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <DatePicker
                label="Start date"
                className="input-sm"
                value={start}
                onChange={(date) => date && setStart(date)}
              />
              <DatePicker
                label="End date"
                className="input-sm"
                value={isMilestone ? start : fitted && endIso ? parseDay(endIso) : end}
                onChange={(date) => date && setEnd(date)}
                minDate={start}
                disabled={isMilestone || fitted}
                hint={
                  isMilestone
                    ? 'A milestone is one day.'
                    : fitted
                      ? 'A group spans its tasks: a new start moves it.'
                      : undefined
                }
                error={
                  !isMilestone && !datesOk && start && end ? 'Ends before it starts.' : undefined
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Labelled label="Priority">
                <Choice
                  label="Priority"
                  value={priority}
                  options={PRIORITIES}
                  onChange={setPriority}
                  pressed={(value) => PRIORITIES.find((item) => item.value === value)?.on ?? ''}
                />
              </Labelled>
              <Labelled label="Type">
                <Choice
                  label="Type"
                  value={type}
                  options={TYPES}
                  onChange={setType}
                  pressed={() => 'border-accent bg-accent-soft text-accent-strong'}
                />
                {task.type === 'group' && type !== 'group' && hasChildren && (
                  <span className="text-caption text-danger">
                    Move or delete its tasks first: a task cannot hold tasks.
                  </span>
                )}
              </Labelled>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label={`Progress ${progressOk ? percent : 0}%`}
                size="sm"
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={progress}
                error={progressOk ? undefined : 'A whole number from 0 to 100.'}
                onChange={(event) => setProgress(event.target.value)}
              />
              <div className="flex flex-col gap-1">
                <Select
                  label="Parent"
                  className="input-sm"
                  value={parentId || '__none'}
                  onValueChange={(value) => setParentId(value === '__none' ? '' : value)}
                  options={[{ value: '__none', label: 'None (top level)' }, ...parents]}
                />
                {becomesGroup && (
                  <span className="text-caption text-ink-muted">
                    It becomes a group holding this task.
                  </span>
                )}
              </div>
            </div>

            <Labelled label="Dependencies">
              <div className="flex flex-col gap-1.5">
                {links.length === 0 && (
                  <span className="text-caption text-ink-muted">It follows no other task.</span>
                )}
                {links.map((link, index) => {
                  const from = byId.get(link.fromTaskId);
                  return (
                    <div
                      key={link.id ?? `new-${link.fromTaskId}`}
                      className="flex items-center gap-2 rounded-lg border border-line bg-field px-2.5 py-1.5"
                    >
                      <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">
                        {from?.name ?? 'A deleted task'}
                      </span>
                      <div role="radiogroup" aria-label="Link type" className="flex gap-1">
                        {LINK_TYPES.map((kind) => (
                          <button
                            key={kind}
                            type="button"
                            role="radio"
                            aria-checked={link.type === kind}
                            title={LINK_NAMES[kind]}
                            className={`rounded px-1.5 py-0.5 text-caption font-semibold ${
                              link.type === kind
                                ? 'bg-accent text-card'
                                : 'text-ink-muted hover:bg-hover hover:text-ink'
                            }`}
                            onClick={() => setLink(index, { type: kind })}
                          >
                            {kind}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        aria-label="One day less"
                        className="btn btn-sm btn-ghost btn-icon"
                        disabled={link.lagDays <= -MAX_LAG}
                        onClick={() => setLink(index, { lagDays: link.lagDays - 1 })}
                      >
                        <MinusIcon />
                      </button>
                      <span
                        className="w-10 text-center text-caption tabular-nums"
                        aria-label={`Lag ${link.lagDays} days`}
                      >
                        {link.lagDays} d
                      </span>
                      <button
                        type="button"
                        aria-label="One day more"
                        className="btn btn-sm btn-ghost btn-icon"
                        disabled={link.lagDays >= MAX_LAG}
                        onClick={() => setLink(index, { lagDays: link.lagDays + 1 })}
                      >
                        <PlusIcon />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove the link from ${from?.name ?? 'this task'}`}
                        className="btn btn-sm btn-ghost btn-icon"
                        onClick={() =>
                          setLinks((current) => current.filter((_, at) => at !== index))
                        }
                      >
                        <CloseIcon />
                      </button>
                    </div>
                  );
                })}
                {linkable.length > 0 && (
                  <Select
                    aria-label="Add a task this one follows"
                    className="input-sm"
                    placeholder="+ Add a task this one follows…"
                    value=""
                    onValueChange={(fromTaskId) =>
                      setLinks((current) => [...current, { fromTaskId, type: 'FS', lagDays: 0 }])
                    }
                    options={linkable.map((item) => ({ value: item.id, label: item.name }))}
                  />
                )}
                {linkError && <span className="text-caption text-danger">{linkError}</span>}
              </div>
            </Labelled>

            <Labelled label="Notes">
              <textarea
                className="input min-h-20"
                rows={3}
                placeholder="Add notes…"
                aria-label="Notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Labelled>
          </fieldset>
        </form>
      </Modal>

      <DeleteTasksDialog
        ids={confirmDelete ? [task.id] : null}
        onClose={() => setConfirmDelete(false)}
        onDone={() => onClose()}
      />
    </>
  );
}
