import { useRef, useState } from 'react';
import { priorityLabel, TASK_PRIORITY_OPTIONS } from '../lib/task-options';
import type { Task } from '../../../shared/api/types';
import ColorPalette from '../../../shared/ui/components/ColorPalette';
import Popover from '../../../shared/ui/components/Popover';
import { useAppStore } from '../../../shared/store/app-store';
import { TASK_COLORS } from '../../../shared/theme/task-colors';
import Tooltip from '../../../shared/ui/components/Tooltip';
import { priorityClass } from '../lib/priority-style';
import { TASK_NAME_MAX } from '../lib/task-rules';

// The cells of a task row that edit in place, so a small change needs no dialog: the color dot, the
// name, and the priority letter (TaskRow.tsx puts them in the row).

export function ColorDot({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip content="Change color">
      <span className="inline-flex">
        <Popover
          open={open}
          onOpenChange={setOpen}
          trigger={
            <button
              type="button"
              aria-label={`Change color of ${task.name}`}
              className="grid size-5 shrink-0 place-items-center rounded-full"
            >
              <span
                aria-hidden
                className="size-3 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)]"
                style={{ backgroundColor: task.color }}
              />
            </button>
          }
        >
          <ColorPalette
            aria-label="Color"
            inline
            colors={TASK_COLORS}
            value={task.color}
            onValueChange={(color) => {
              setOpen(false);
              if (color !== task.color) void useAppStore.getState().updateTask(task.id, { color });
            }}
          />
        </Popover>
      </span>
    </Tooltip>
  );
}

// The name is text until clicked; then it is an input. Enter or leaving the field saves,
// Esc puts the old name back, and an empty name is never saved.
export function EditableName({
  task,
  bold,
  compact = false,
}: {
  task: Task;
  bold: boolean;
  compact?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(task.name);
  // The new name while it saves, so the old one does not flash back until the answer comes.
  const [saving, setSaving] = useState<string | null>(null);
  // Enter and blur both want to save, and Esc must not save: this makes the first one win.
  const finished = useRef(false);

  const start = () => {
    finished.current = false;
    setValue(task.name);
    setEditing(true);
  };
  const finish = (save: boolean) => {
    if (finished.current) return;
    finished.current = true;
    setEditing(false);
    const name = value.trim();
    if (save && name && name !== task.name) {
      setSaving(name);
      const failure: { conflict?: boolean } = {};
      void useAppStore
        .getState()
        .updateTask(task.id, { name }, failure)
        .then((saved) => {
          setSaving(null);
          // Not saved (a toast says why): open again with what was typed, not lost. Not after a
          // conflict: the conflict dialog asks what to keep (Use mine saves it), and a field
          // open behind it would save on its own when the dialog takes the focus.
          if (!saved && !failure.conflict) {
            finished.current = false;
            setValue(name);
            setEditing(true);
          }
        });
    }
  };

  if (editing) {
    return (
      <input
        autoFocus
        aria-label={`Name of task ${task.name}`}
        className="input min-w-0 flex-1 input-sm"
        value={value}
        maxLength={TASK_NAME_MAX}
        onChange={(event) => setValue(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={() => finish(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') finish(true);
          if (event.key === 'Escape') finish(false);
        }}
      />
    );
  }
  return (
    <Tooltip content={saving ?? task.name} side="top">
      <button
        type="button"
        className={`min-w-0 flex-1 truncate text-left text-ink ${compact ? 'text-caption' : 'text-body'} ${bold ? 'font-semibold' : 'font-medium'} ${saving === null ? '' : 'opacity-60'}`}
        aria-busy={saving !== null}
        onClick={start}
      >
        {saving ?? task.name}
      </button>
    </Tooltip>
  );
}

export function PriorityBadge({ task }: { task: Task }) {
  const [open, setOpen] = useState(false);
  const label = priorityLabel(task.priority);
  return (
    <Tooltip content={`${label} priority`}>
      <span className="inline-flex">
        <Popover
          open={open}
          onOpenChange={setOpen}
          align="end"
          trigger={
            <button
              type="button"
              aria-label={`${label} priority, change priority of ${task.name}`}
              className={`grid size-5 shrink-0 place-items-center rounded-full border text-caption font-semibold ${priorityClass(task.priority)}`}
            >
              {label.charAt(0)}
            </button>
          }
        >
          <div role="group" aria-label="Priority" className="flex flex-col gap-1">
            {TASK_PRIORITY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={option.value === task.priority}
                className="flex items-center gap-2 rounded-md px-2 py-1 text-left text-body hover:bg-hover aria-pressed:font-semibold"
                onClick={() => {
                  setOpen(false);
                  if (option.value !== task.priority) {
                    void useAppStore.getState().updateTask(task.id, { priority: option.value });
                  }
                }}
              >
                <span
                  aria-hidden
                  className={`grid size-5 place-items-center rounded-full border text-caption font-semibold ${priorityClass(option.value)}`}
                >
                  {option.label.charAt(0)}
                </span>
                {option.label}
              </button>
            ))}
          </div>
        </Popover>
      </span>
    </Tooltip>
  );
}

// In the chart's list the library keeps the real drag handle and fold arrow in a column of its own,
// which takes no room (see theme/chart.css). The card shows its own, and they hand the press on to
// the library's, found in the same row, so the library's drag and fold work as they always do.

/** Six dots: what the library draws as its row handle. */
export function GripIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      {[4, 8, 12].map((y) => (
        <g key={y}>
          <circle cx="6" cy={y} r="1.2" />
          <circle cx="10" cy={y} r="1.2" />
        </g>
      ))}
    </svg>
  );
}
