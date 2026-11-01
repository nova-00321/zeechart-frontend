import { useRef, useState } from 'react';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_TYPE_OPTIONS,
  type TaskPriority,
  type TaskType,
} from '../lib/task-options';
import { toIsoDate } from '../../../shared/utils/date';
import { defaultDateRange } from '../../../shared/ui/lib/calendar';
import ColorPalette from '../../../shared/ui/components/ColorPalette';
import DateRangePicker, { type DateRange } from '../../../shared/ui/components/DateRangePicker';
import Input from '../../../shared/ui/components/Input';
import Select from '../../../shared/ui/components/Select';
import { useAppStore } from '../../../shared/store/app-store';
import { DEFAULT_TASK_COLOR, TASK_COLORS } from '../../../shared/theme/task-colors';
import { TASK_NAME_MAX } from '../lib/task-rules';

// Adds a task to the selected project. Layout: title and Add button on top, a divider, then the
// name and priority, the dates and type, and the color palette across the full width.
export default function AddTaskBoard() {
  const selected = useAppStore((state) =>
    state.projects.find((project) => project.id === state.selectedProjectId),
  );
  const creating = useAppStore((state) => state.taskCreating);
  const [name, setName] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [type, setType] = useState<TaskType>('task');
  const [color, setColor] = useState(DEFAULT_TASK_COLOR);
  const [range, setRange] = useState<DateRange | undefined>(defaultDateRange);
  const nameRef = useRef<HTMLInputElement>(null);

  const trimmed = name.trim();
  // The date range fills in one end at a time, so both ends must be there.
  const hasDates = Boolean(range?.from && range.to);
  // A viewer can't add tasks: the form stays, disabled, saying why.
  const viewer = selected?.role === 'viewer';
  // Nor anyone while the project is archived (read-only until an owner reopens it).
  const archived = selected?.archived === true;
  const readOnly = viewer || archived;
  const canAdd = Boolean(selected) && !readOnly && trimmed.length > 0 && hasDates && !creating;

  const submit = async () => {
    if (!canAdd || !selected || !range?.from || !range.to) return;
    const added = await useAppStore.getState().createTask({
      name: trimmed,
      projectId: selected.id,
      startDate: toIsoDate(range.from),
      endDate: toIsoDate(range.to),
      priority,
      type,
      color,
    });
    // Keep the other choices (people usually add several similar tasks); only the name starts over.
    if (added) {
      setName('');
      nameRef.current?.focus();
    }
  };

  return (
    <form
      aria-labelledby="add-task-heading"
      data-cursor-anchor="card:add-task"
      className="@container flex min-w-0 flex-col gap-2 rounded-xl border border-line bg-card px-3 py-2.5 shadow-card"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="add-task-heading" className="text-lead text-ink">
          Add task
        </h2>
        {readOnly && (
          <span className="mr-auto text-caption text-ink-muted">
            {archived ? 'Archived: read-only' : 'You can view, not edit'}
          </span>
        )}
        <button
          type="submit"
          disabled={!canAdd}
          title={
            !selected
              ? 'Select a project first'
              : archived
                ? 'This project is archived. Reopen it to add tasks'
                : viewer
                  ? 'You can view this project, not change it'
                  : undefined
          }
          className="btn btn-primary btn-sm"
        >
          {creating ? 'Adding…' : 'Add'}
        </button>
      </div>

      <hr className="border-t border-line" />

      {/* Disabling the fieldset disables every control inside it while no project is selected, or it is only yours to view. */}
      <fieldset
        disabled={!selected || readOnly}
        className="m-0 grid min-w-0 gap-x-3 gap-y-2 border-0 p-0 @xs:grid-cols-2"
      >
        <Input
          ref={nameRef}
          label="Name"
          size="sm"
          placeholder="Task name"
          value={name}
          maxLength={TASK_NAME_MAX}
          autoComplete="off"
          required
          onChange={(event) => setName(event.target.value)}
        />
        <Select
          label="Priority"
          className="input-sm"
          value={priority}
          onValueChange={setPriority}
          options={TASK_PRIORITY_OPTIONS}
        />
        <DateRangePicker label="Dates" className="input-sm" value={range} onChange={setRange} />
        <Select
          label="Type"
          className="input-sm"
          value={type}
          onValueChange={setType}
          options={TASK_TYPE_OPTIONS}
        />
        <ColorPalette
          label="Color"
          inline
          colors={TASK_COLORS}
          value={color}
          onValueChange={setColor}
          className="@xs:col-span-2"
        />
      </fieldset>
    </form>
  );
}
