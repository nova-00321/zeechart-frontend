import { useEffect, useMemo, useState } from 'react';
import { TASK_PRIORITY_OPTIONS } from '../../api/task-options';
import Dropdown from '../../components/ui/Dropdown';
import Modal from '../../components/ui/Modal';
import Tooltip from '../../components/ui/Tooltip';
import { canEditProject, useAppStore } from '../../store/app-store';
import {
  CloseIcon,
  ExpandIcon,
  FlagIcon,
  GroupIcon,
  TrashIcon,
} from '../../components/icons/icons';
import EditTaskModal from './EditTaskModal';
import { DeleteTasksDialog, GroupTasksDialog } from './TaskDialogs';
import { buildTaskTree, type TaskNode } from './task-tree';
import TaskRow from './TaskRow';
import { useEditingTask } from './use-editing-task';

// Three rows across once the list is 42rem wide (so names still have room), two from 28rem, else
// one. Container queries, so the columns follow the board's own width, not the window's.
const GRID = 'grid gap-2 p-1.5 @md:grid-cols-2 @2xl:grid-cols-3';
// The expanded dialog is wide enough for a fourth column.
const GRID_BIG = `${GRID} @5xl:grid-cols-4`;

function ListSkeleton() {
  return (
    <div role="status" className={GRID}>
      <span className="sr-only">Loading tasks…</span>
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          aria-hidden
          className="h-9 animate-pulse rounded-md bg-field motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

const NO_SELECTION: ReadonlySet<string> = new Set();

// The selected project's tasks as a tree: a group is a full-width row with its children nested
// and indented under it (all shown unless the group is collapsed). Hovering a row reveals its
// checkbox and delete button; once a task is checked, icon buttons for the checked tasks appear
// on the left (Delete, Set priority, Group).
export default function TaskBoard() {
  const selectedProjectId = useAppStore((state) => state.selectedProjectId);
  const tasks = useAppStore((state) => state.tasks);
  const status = useAppStore((state) => state.tasksStatus);
  const busy = useAppStore((state) => state.tasksBusy);
  // A viewer only looks: no checkboxes, menus or actions.
  const canEdit = useAppStore(canEditProject);

  // The checked tasks live in the store, because a bar clicked on the chart checks its task here.
  const checkedInStore = useAppStore((state) => state.checkedTaskIds);
  // Ids waiting for the delete confirmation; null when the dialog is closed.
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [editing, setEditingId] = useEditingTask();
  // Ids waiting for a group name; null when the dialog is closed.
  const [grouping, setGrouping] = useState<string[] | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(NO_SELECTION);

  // Made a viewer by an owner while a dialog was open: it closes (its Save would only be refused).
  useEffect(
    () =>
      useAppStore.subscribe((state, previous) => {
        if (!canEditProject(state) && canEditProject(previous)) {
          setEditingId(null);
          setPendingDelete(null);
          setGrouping(null);
        }
      }),
    [setEditingId],
  );

  // Follow the project picker: load that project's tasks, or forget them when none is selected.
  useEffect(() => {
    const { fetchTasks, clearTasks } = useAppStore.getState();
    if (selectedProjectId) void fetchTasks(selectedProjectId);
    else clearTasks();
  }, [selectedProjectId]);

  const tree = useMemo(() => buildTaskTree(tasks), [tasks]);
  // Only tasks that still exist count (one may have been deleted since it was checked).
  const checkedIds = useMemo(
    () => tasks.filter((task) => checkedInStore.includes(task.id)).map((task) => task.id),
    [checkedInStore, tasks],
  );

  const select = (ids: string[]) => useAppStore.getState().setCheckedTaskIds(ids);
  const toggleChecked = (id: string) =>
    select(checkedIds.includes(id) ? checkedIds.filter((x) => x !== id) : [...checkedIds, id]);
  const toggleCollapsed = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const { setTasksPriority, duplicateTask, releaseGroup } = useAppStore.getState();
  // A menu action on a checked task applies to every checked task; on any other task, to it alone.
  const targets = (id: string) => (checkedIds.includes(id) ? checkedIds : [id]);

  const renderNodes = (nodes: TaskNode[]) => (
    <ul aria-label="Tasks" className={expanded ? GRID_BIG : GRID}>
      {nodes.map(({ task, outline, children }) => {
        const isGroup = task.type === 'group';
        const isCollapsed = collapsed.has(task.id);
        return (
          <li
            key={task.id}
            className={`min-w-0 ${isGroup ? 'flex flex-col gap-2 @md:col-span-full' : ''}`}
          >
            <TaskRow
              task={task}
              outline={outline}
              checked={checkedIds.includes(task.id)}
              childCount={children.length}
              collapsed={isGroup ? isCollapsed : undefined}
              onToggleCollapsed={isGroup ? () => toggleCollapsed(task.id) : undefined}
              onToggleChecked={toggleChecked}
              onEdit={setEditingId}
              onDelete={(id) => setPendingDelete(targets(id))}
              onDuplicate={(id) => void duplicateTask(id)}
              onGroup={(id) => setGrouping(targets(id))}
              onUnlock={(id) => void releaseGroup(id)}
              readOnly={!canEdit}
            />
            {isGroup && !isCollapsed && children.length > 0 && (
              <div className="ml-4 border-l-2 border-line-strong">{renderNodes(children)}</div>
            )}
          </li>
        );
      })}
    </ul>
  );

  // The actions and the list, shown in the board itself or, when expanded, in the big dialog.
  const boardBody = (
    <>
      {canEdit && checkedIds.length > 0 && (
        <div
          role="toolbar"
          aria-label="Actions for the checked tasks"
          className="flex w-9 shrink-0 flex-col items-center gap-1.5"
        >
          <span className="text-caption text-ink-muted tabular-nums">
            {checkedIds.length}
            <span className="sr-only"> selected</span>
          </span>
          <Tooltip content="Delete" side="right">
            <button
              type="button"
              aria-label="Delete the checked tasks"
              className="btn btn-sm btn-danger btn-icon"
              disabled={busy}
              onClick={() => setPendingDelete(checkedIds)}
            >
              <TrashIcon />
            </button>
          </Tooltip>
          <Tooltip content="Set priority" side="right">
            <span className="inline-flex">
              <Dropdown
                trigger={
                  <button
                    type="button"
                    aria-label="Set priority of the checked tasks"
                    className="btn btn-secondary btn-sm btn-icon"
                    disabled={busy}
                  >
                    <FlagIcon />
                  </button>
                }
              >
                {TASK_PRIORITY_OPTIONS.map((option) => (
                  <Dropdown.Item
                    key={option.value}
                    onSelect={() => void setTasksPriority(checkedIds, option.value)}
                  >
                    {option.label}
                  </Dropdown.Item>
                ))}
              </Dropdown>
            </span>
          </Tooltip>
          <Tooltip content="Group" side="right">
            <button
              type="button"
              aria-label="Group the checked tasks"
              className="btn btn-secondary btn-sm btn-icon"
              disabled={busy}
              onClick={() => setGrouping(checkedIds)}
            >
              <GroupIcon />
            </button>
          </Tooltip>
          <Tooltip content="Clear selection" side="right">
            <button
              type="button"
              aria-label="Clear the selection"
              className="btn btn-sm btn-ghost btn-icon"
              onClick={() => select([])}
            >
              <CloseIcon />
            </button>
          </Tooltip>
        </div>
      )}

      <div
        className={`@container min-h-0 min-w-0 flex-1 overflow-y-auto ${expanded ? '' : 'max-h-96 xl:max-h-none'}`}
      >
        {status === 'loading' ? (
          <ListSkeleton />
        ) : status === 'error' && selectedProjectId ? (
          <button
            type="button"
            className="m-1.5 btn btn-secondary btn-sm"
            onClick={() => void useAppStore.getState().fetchTasks(selectedProjectId)}
          >
            Retry loading
          </button>
        ) : tasks.length === 0 ? (
          <p className="p-1.5 text-caption text-ink-muted">
            {selectedProjectId ? 'No tasks yet.' : 'Select a project to see its tasks.'}
          </p>
        ) : (
          renderNodes(tree)
        )}
      </div>
    </>
  );

  return (
    <section
      aria-labelledby="tasks-heading"
      data-cursor-anchor="card:tasks"
      aria-busy={status === 'loading' || busy}
      // Hidden on a phone (under the md breakpoint): it stays mounted, because it is what loads the
      // tasks, and the chart shows them.
      className="hidden min-h-32 min-w-0 gap-2 rounded-xl border border-line bg-card p-3 shadow-card md:col-span-2 md:flex xl:col-span-1 xl:h-0 xl:min-h-full"
    >
      <h2 id="tasks-heading" className="sr-only">
        Tasks ({tasks.length})
      </h2>

      {!expanded && boardBody}

      {!expanded && (
        <div className="flex w-7 shrink-0 flex-col items-center">
          <Tooltip content="Expand" side="left">
            <button
              type="button"
              aria-label="Expand the task board"
              className="btn btn-sm btn-ghost btn-icon"
              onClick={() => setExpanded(true)}
            >
              <ExpandIcon />
            </button>
          </Tooltip>
        </div>
      )}

      <Modal
        open={expanded}
        onOpenChange={setExpanded}
        size="lg"
        title={`Tasks (${tasks.length})`}
        className="h-[85vh] max-w-[min(88rem,100%)]!"
      >
        <div className="flex min-h-0 flex-1 gap-3">{expanded && boardBody}</div>
      </Modal>

      <DeleteTasksDialog
        ids={pendingDelete}
        onClose={() => setPendingDelete(null)}
        // From the selection as it is when the delete ends, not as it was when the dialog opened.
        onDone={(deleted) => useAppStore.getState().uncheckTasks(deleted)}
      />

      <GroupTasksDialog
        ids={grouping}
        onClose={() => setGrouping(null)}
        onDone={() => select([])}
      />

      {editing && (
        <EditTaskModal key={editing.id} task={editing} onClose={() => setEditingId(null)} />
      )}
    </section>
  );
}
