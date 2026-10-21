import { memo, useRef, useState } from 'react';
import { priorityLabel, TASK_PRIORITY_OPTIONS } from '../lib/task-options';
import type { Task } from '../../../shared/api/types';
import ColorPalette from '../../../shared/ui/ColorPalette';
import Popover from '../../../shared/ui/Popover';
import { useAppStore } from '../../../shared/store/app-store';
import { TASK_COLORS } from '../../../shared/theme/task-colors';
import ContextMenu from '../../../shared/ui/ContextMenu';
import Tooltip from '../../../shared/ui/Tooltip';
import {
  CloseIcon,
  CopyIcon,
  EditIcon,
  GroupIcon,
  TrashIcon,
  TriangleRightIcon,
  UnlockIcon,
} from '../../../shared/icons/icons';
import { formatDay, formatDuration } from '../../../shared/utils/date';

// One task as a row, in two places: the task board (`board`: the full row) and the chart's own
// left table (`chart`: no checkbox, menu or fold arrow, the chart has its own). Most of it edits in
// place, so a small change needs no dialog: the color dot, the name, the priority letter; the day
// pill opens the full edit. Rows are memoized (see the end of the file): the chart rebuilds its
// cells often, and a row should only render again when its own task changed.

// The letter says the priority; the tint only adds to it.
const PRIORITY_BADGE: Record<string, string> = {
  low: 'border-line-strong bg-field text-ink-muted',
  medium: 'border-warning-line bg-warning-soft text-warning',
  high: 'border-danger-line bg-danger-soft text-danger',
};

const priorityClass = (priority: string) => PRIORITY_BADGE[priority] ?? PRIORITY_BADGE.low;

// The checkbox and the delete button share this, so they always appear and disappear together:
// hidden at rest, shown while the row is hovered or holds keyboard focus, and kept shown on a
// selected row (so you can see what is checked) and on touch screens (which have no hover).
const REVEAL =
  'opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 [@media(hover:none)]:opacity-100';
// Small round chips pinned to the row's corners, so hidden controls take no room in a narrow row.
const CHIP =
  'absolute z-10 grid size-5 place-items-center rounded-full border border-line-strong bg-card shadow-sm';

function ColorDot({ task }: { task: Task }) {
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
function EditableName({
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
        maxLength={255}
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

function PriorityBadge({ task }: { task: Task }) {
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
const libraryPart = (from: Element, selector: string) =>
  from.closest('.x-gantt-table-row')?.querySelector<HTMLElement>(selector) ?? null;

/** Six dots: what the library draws as its row handle. */
function GripIcon() {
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

export interface TaskRowProps {
  task: Task;
  outline: string;
  checked: boolean;
  childCount: number;
  /** Only given for groups. */
  collapsed?: boolean;
  onToggleCollapsed?: (id: string) => void;
  onToggleChecked: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  /** The right-click menu actions. */
  onDuplicate: (id: string) => void;
  onGroup: (id: string) => void;
  /** Release a group's tasks. Only used on groups. */
  onUnlock: (id: string) => void;
  /**
   * `board` is the full row. `chart` is the row inside the chart's left table: no checkbox,
   * delete button, fold arrow or right-click menu (the chart has its own fold arrow and the
   * actions belong to the task board), but name, color, priority and the day pill still edit.
   */
  variant?: 'board' | 'chart';
  /**
   * The chart is locked, or the project is only yours to view: the row only shows the task (no
   * drag handle, checkbox, delete button or menu; nothing edits).
   */
  readOnly?: boolean;
  /** The chart's rows are half height: a smaller, tighter row. */
  compact?: boolean;
}

// One compact row. Left to right: order, color (click to change), name (click to rename),
// length (click to edit the task), progress, priority (click to change). The checkbox and the
// delete button sit on the corners and show on hover.
function TaskRow({
  task,
  outline,
  checked,
  childCount,
  collapsed,
  onToggleCollapsed,
  onToggleChecked,
  onEdit,
  onDelete,
  onDuplicate,
  onGroup,
  onUnlock,
  variant = 'board',
  readOnly = false,
  compact = false,
}: TaskRowProps) {
  const inChart = variant === 'chart';
  const isMilestone = task.type === 'milestone';
  const isGroup = task.type === 'group';
  const reveal = `${REVEAL} ${checked ? 'opacity-100' : ''}`;

  const row = (
    <div
      // In the task board, a live cursor over this task is shown over it on every screen (in the
      // chart the chart places it: cursor-anchors.ts).
      data-cursor-anchor={inChart ? undefined : `task:${task.id}`}
      className={`group/row @container/row relative flex min-w-0 items-center rounded-md border-l-4 px-2 ${
        compact ? 'gap-1 py-0 text-caption [&_.size-5]:size-4' : 'gap-1.5 py-1.5'
      } ${
        checked ? 'border-accent bg-accent-soft' : 'border-line-strong bg-field'
      } ${isGroup ? 'font-semibold' : ''}`}
    >
      {!inChart && !readOnly && (
        <span className={`${CHIP} -top-1.5 -left-1.5 ${reveal}`}>
          <input
            type="checkbox"
            className="size-3.5 accent-success"
            checked={checked}
            aria-label={`Select ${task.name}`}
            onChange={() => onToggleChecked(task.id)}
          />
        </span>
      )}
      {!inChart && !readOnly && (
        <Tooltip content="Delete" side="top">
          <button
            type="button"
            aria-label={`Delete ${task.name}`}
            className={`${CHIP} -top-1.5 -right-1.5 text-ink-muted hover:text-danger ${reveal}`}
            onClick={() => onDelete(task.id)}
          >
            <span className="grid size-3 place-items-center [&>svg]:size-3!">
              <CloseIcon />
            </span>
          </button>
        </Tooltip>
      )}

      {inChart && !readOnly && (
        <span
          role="button"
          tabIndex={-1}
          aria-label={`Drag ${task.name} to another place`}
          className="-ml-1 grid size-5 shrink-0 cursor-grab place-items-center rounded text-ink-muted hover:bg-hover hover:text-ink active:cursor-grabbing [&>svg]:size-3.5"
          onMouseDown={(press) => {
            if (press.button !== 0) return;
            const handle = libraryPart(press.currentTarget, '.x-gantt-drag-handle');
            if (!handle) return;
            press.preventDefault();
            press.stopPropagation();
            handle.dispatchEvent(
              new MouseEvent('mousedown', {
                bubbles: true,
                cancelable: true,
                clientX: press.clientX,
                clientY: press.clientY,
                button: 0,
                buttons: 1,
                view: window,
              }),
            );
          }}
        >
          <GripIcon />
        </span>
      )}
      <span
        className="w-7 shrink-0 text-right text-caption font-normal text-ink-muted tabular-nums"
        aria-label={`Number ${outline}`}
      >
        {outline}
      </span>
      {isGroup && !inChart && (
        <Tooltip content={collapsed ? 'Expand' : 'Collapse'} side="top">
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${task.name}`}
            className={`grid size-5 shrink-0 place-items-center text-ink-muted transition-transform [&>svg]:size-3! ${collapsed ? '' : 'rotate-90'}`}
            onClick={() => onToggleCollapsed?.(task.id)}
          >
            <TriangleRightIcon />
          </button>
        </Tooltip>
      )}
      {isGroup && inChart && childCount > 0 && (
        <button
          type="button"
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${task.name}`}
          className={`grid size-5 shrink-0 place-items-center rounded text-accent-strong transition-transform hover:bg-hover [&>svg]:size-3! ${collapsed ? '' : 'rotate-90'}`}
          onClick={(click) => {
            click.stopPropagation();
            libraryPart(click.currentTarget, '.x-gantt-table-cell__expand')?.dispatchEvent(
              new MouseEvent('click', { bubbles: true, cancelable: true, view: window }),
            );
          }}
        >
          <TriangleRightIcon />
        </button>
      )}
      {isGroup && (
        <span
          aria-hidden
          className="grid shrink-0 place-items-center text-ink-muted [&>svg]:size-4!"
        >
          <GroupIcon />
        </span>
      )}
      {readOnly ? (
        <span aria-hidden className="grid size-5 shrink-0 place-items-center">
          <span
            className="size-3 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)]"
            style={{ backgroundColor: task.color }}
          />
        </span>
      ) : (
        <ColorDot task={task} />
      )}
      {readOnly ? (
        <span
          title={task.name}
          className={`min-w-0 flex-1 truncate text-ink ${compact ? 'text-caption' : 'text-body'} ${
            isGroup ? 'font-semibold' : 'font-medium'
          }`}
        >
          {task.name}
        </span>
      ) : (
        <EditableName task={task} bold={isGroup} compact={compact} />
      )}
      {isGroup && (
        <span className="shrink-0 text-caption font-normal text-ink-muted">({childCount})</span>
      )}

      <Tooltip content={`${formatDay(task.startDate)} – ${formatDay(task.endDate)}`} side="top">
        <button
          type="button"
          aria-label={`${readOnly ? '' : 'Edit '}${task.name}: ${formatDay(task.startDate)} to ${formatDay(task.endDate)}`}
          className={`badge shrink-0 rounded-full tabular-nums badge-sm badge-neutral ${
            compact ? 'py-0 leading-4' : ''
          } ${readOnly ? 'cursor-default' : ''}`}
          onClick={readOnly ? undefined : () => onEdit(task.id)}
        >
          {isMilestone ? formatDay(task.startDate) : formatDuration(task)}
        </button>
      </Tooltip>
      {/* A narrow row gives the name the room of the progress. */}
      {!isMilestone && (
        <span className="w-9 shrink-0 text-right text-caption font-normal text-ink-muted tabular-nums @max-[15rem]/row:hidden">
          {task.progress}%
        </span>
      )}
      {readOnly ? (
        <span
          aria-label={`${priorityLabel(task.priority)} priority`}
          className={`grid size-5 shrink-0 place-items-center rounded-full border text-caption font-semibold ${priorityClass(task.priority)}`}
        >
          {priorityLabel(task.priority).charAt(0)}
        </span>
      ) : (
        <PriorityBadge task={task} />
      )}
    </div>
  );

  // Read-only (a locked chart, or a project you only view): nothing to act on, so no menu.
  if (inChart || readOnly) return row;
  return (
    <ContextMenu
      areaClassName="block"
      menu={
        <>
          <ContextMenu.Item icon={<EditIcon />} onSelect={() => onEdit(task.id)}>
            Edit Task
          </ContextMenu.Item>
          <ContextMenu.Item icon={<CopyIcon />} onSelect={() => onDuplicate(task.id)}>
            Duplicate task
          </ContextMenu.Item>
          <ContextMenu.Item icon={<GroupIcon />} onSelect={() => onGroup(task.id)}>
            Group task
          </ContextMenu.Item>
          {isGroup && (
            <ContextMenu.Item icon={<UnlockIcon />} onSelect={() => onUnlock(task.id)}>
              Unlock group from its tasks
            </ContextMenu.Item>
          )}
          <ContextMenu.Separator />
          <ContextMenu.Item danger icon={<TrashIcon />} onSelect={() => onDelete(task.id)}>
            Delete
          </ContextMenu.Item>
        </>
      }
    >
      {row}
    </ContextMenu>
  );
}

/**
 * Memoized: a row renders again only when its own task (or what it was given) changed, not each
 * time the board or the chart renders. The chart rebuilds its table cells on every update, and each
 * cell used to render its whole row again.
 */
export default memo(TaskRow);
