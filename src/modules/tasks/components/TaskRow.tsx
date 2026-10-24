import { memo } from 'react';
import { priorityLabel } from '../lib/task-options';
import type { Task } from '../../../shared/api/types';
import ContextMenu from '../../../shared/ui/components/ContextMenu';
import Tooltip from '../../../shared/ui/components/Tooltip';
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
import { priorityClass } from '../lib/priority-style';
import { ColorDot, EditableName, GripIcon, PriorityBadge } from './TaskRowCells';

// One task as a row, in two places: the task board (`board`: the full row) and the chart's own
// left table (`chart`: no checkbox, menu or fold arrow, the chart has its own). Most of it edits in
// place, so a small change needs no dialog: the color dot, the name, the priority letter; the day
// pill opens the full edit. Rows are memoized (see the end of the file): the chart rebuilds its
// cells often, and a row should only render again when its own task changed.

// The checkbox and the delete button share this, so they always appear and disappear together:
// hidden at rest, shown while the row is hovered or holds keyboard focus, and kept shown on a
// selected row (so you can see what is checked) and on touch screens (which have no hover).
const REVEAL =
  'opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 [@media(hover:none)]:opacity-100';
// Small round chips pinned to the row's corners, so hidden controls take no room in a narrow row.
const CHIP =
  'absolute z-10 grid size-5 place-items-center rounded-full border border-line-strong bg-card shadow-sm';

const libraryPart = (from: Element, selector: string) =>
  from.closest('.x-gantt-table-row')?.querySelector<HTMLElement>(selector) ?? null;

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
