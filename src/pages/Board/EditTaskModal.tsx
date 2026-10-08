import { useState, type FormEvent } from 'react';
import { TASK_PRIORITY_OPTIONS, type TaskPriority } from '../../api/task-options';
import type { Task } from '../../api/types';
import { toIsoDate } from '../../components/ui/calendar';
import { ColorPalette } from '../../components/ui/ColorPalette';
import { DateRangePicker, type DateRange } from '../../components/ui/DateRangePicker';
import { Input } from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { useAppStore } from '../../store/app-store';
import { TASK_COLORS } from '../../theme/task-colors';
import { parseDay } from './task-format';

// Edits one task: name, dates, priority, progress and color. The form is mounted only while the
// dialog is open (see `TaskBoard`), so it always starts from the task's saved values.
export default function EditTaskModal({ task, onClose }: { task: Task; onClose: () => void }) {
  const [name, setName] = useState(task.name);
  const [range, setRange] = useState<DateRange | undefined>({
    from: parseDay(task.startDate),
    to: parseDay(task.endDate),
  });
  const [priority, setPriority] = useState(task.priority as TaskPriority);
  const [progress, setProgress] = useState(String(task.progress));
  const [color, setColor] = useState(task.color);
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();
  const percent = Number(progress);
  const progressOk = progress !== '' && Number.isInteger(percent) && percent >= 0 && percent <= 100;
  const canSave = trimmed.length > 0 && Boolean(range?.from && range.to) && progressOk && !saving;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSave || !range?.from || !range.to) return;
    // Only what was changed: a reload while the dialog was open (a task a link pushed, a group that
    // moved) may have new dates, and sending the old ones back would undo that.
    const patch: Parameters<ReturnType<typeof useAppStore.getState>['updateTask']>[1] = {};
    if (trimmed !== task.name) patch.name = trimmed;
    const [from, to] = [toIsoDate(range.from), toIsoDate(range.to)];
    if (from !== task.startDate.slice(0, 10)) patch.startDate = from;
    if (to !== task.endDate.slice(0, 10)) patch.endDate = to;
    if (priority !== task.priority) patch.priority = priority;
    if (percent !== task.progress) patch.progress = percent;
    if (color !== task.color) patch.color = color;
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    setSaving(true);
    const saved = await useAppStore.getState().updateTask(task.id, patch);
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <Modal
      open
      // Don't let Esc or a click outside close it while the request is running.
      onOpenChange={(open) => !open && !saving && onClose()}
      size="md"
      title="Edit task"
    >
      <form className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
        <Input
          label="Name"
          size="sm"
          value={name}
          maxLength={255}
          autoComplete="off"
          required
          onChange={(event) => setName(event.target.value)}
        />
        <DateRangePicker label="Dates" className="input-sm" value={range} onChange={setRange} />
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Priority"
            className="input-sm"
            value={priority}
            onValueChange={setPriority}
            options={TASK_PRIORITY_OPTIONS}
          />
          <Input
            label="Progress (%)"
            size="sm"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            value={progress}
            error={progressOk ? undefined : 'Enter a whole number from 0 to 100.'}
            onChange={(event) => setProgress(event.target.value)}
          />
        </div>
        <ColorPalette
          label="Color"
          inline
          colors={TASK_COLORS}
          value={color}
          onValueChange={setColor}
        />
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!canSave}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
