import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { versionOf, withBaseVersions } from '../../../shared/api/core/row-versions';
import type { TaskPriority, TaskType } from '../lib/task-options';
import type { Task } from '../../../shared/api/types';
import { DAY_MS, addDaysIso, parseDay, toIsoDate } from '../../../shared/utils/date';
import ColorPalette from '../../../shared/ui/components/ColorPalette';
import DatePicker from '../../../shared/ui/components/DatePicker';
import Input from '../../../shared/ui/components/Input';
import Modal from '../../../shared/ui/components/Modal';
import Popover from '../../../shared/ui/components/Popover';
import Select from '../../../shared/ui/components/Select';
import { canEditProject, useAppStore } from '../../../shared/store/app-store';
import { TASK_COLORS } from '../../../shared/theme/task-colors';
import { toDraft, type LinkDraft } from '../lib/link-draft';
import { saveLinks } from '../lib/save-links';
import { parentChoices, tasksInside } from '../lib/task-parents';
import { Choice, Labelled } from './FormBits';
import { DeleteTasksDialog } from './TaskDialogs';
import TaskLinksField from './TaskLinksField';
import { nameLength, TASK_NAME_MAX } from '../lib/task-rules';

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
  const inside = useMemo(() => tasksInside(tasks, task.id), [tasks, task.id]);
  const parents = useMemo(() => parentChoices(tasks, inside), [tasks, inside]);
  const becomesGroup = byId.get(parentId)?.type === 'task';
  const linkable = tasks.filter(
    (item) => !inside.has(item.id) && !links.some((link) => link.fromTaskId === item.id),
  );

  const trimmed = name.trim();
  // A name set before the limit (#104) may stay as it is; a new or changed one must fit. maxLength
  // stops typing past 40, but an old longer name only shortened a little would still be refused.
  const nameTooLong = trimmed !== opened.name && nameLength(trimmed) > TASK_NAME_MAX;
  // A group's progress is the average of its tasks, kept by the server (backend #80): shown, not
  // typed, and never sent. It is a group when it is chosen as one here (the type is saved first),
  // or when someone else made it one meanwhile and this dialog keeps the type it opened with (then
  // no type change is sent, and a progress would be refused).
  const progressComputed = type === 'group' || (task.type === 'group' && type === opened.type);
  // What the server has or will set: a group's own (`task` is the live row), or 0% for a task made a
  // group here (a task holds no tasks, and a group with none is 0%).
  const groupProgress = task.type === 'group' ? task.progress : 0;
  const percent = Number(progress);
  const progressOk =
    progressComputed ||
    (progress !== '' && Number.isInteger(percent) && percent >= 0 && percent <= 100);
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
    if (!progressComputed && percent !== opened.progress) patch.progress = percent;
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
  const canSave = changed && trimmed.length > 0 && !nameTooLong && datesOk && progressOk && !saving;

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
      // Links: what was done is noted at once, so a retry after a refusal only does the rest.
      const result = await saveLinks(task.id, initialLinks, links);
      setInitialLinks(result.saved);
      setLinks(result.drafts);
      if (result.error) {
        setLinkError(result.error);
        return false;
      }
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
                maxLength={TASK_NAME_MAX}
                error={nameTooLong ? `Use at most ${TASK_NAME_MAX} characters.` : undefined}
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
                  onChange={(next) => {
                    // Back from a group to a task: the field starts at the group's progress now, so
                    // what is shown is what is kept.
                    if (next !== 'group' && progressComputed) setProgress(String(task.progress));
                    setType(next);
                  }}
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
              {progressComputed ? (
                <Input
                  label={`Progress ${groupProgress}%`}
                  size="sm"
                  type="number"
                  value={groupProgress}
                  readOnly
                  hint="The average of its tasks"
                />
              ) : (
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
              )}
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

            <TaskLinksField
              links={links}
              setLinks={setLinks}
              tasksById={byId}
              linkable={linkable}
              error={linkError}
            />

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
