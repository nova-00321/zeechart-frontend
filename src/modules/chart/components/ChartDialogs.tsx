import type { Dependency, ProjectEvent, Task } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import { LinkControl, LinkNotice, type LinkNoticeState } from '../../dependencies';
import { EventModal } from '../../events';
import { DeleteTasksDialog, EditTaskModal, GroupTasksDialog } from '../../tasks';
import ChartMenu, { type ChartMenuState } from './ChartMenu';

type At = { x: number; y: number };

interface ChartDialogsProps {
  tasks: readonly Task[];
  dependencies: readonly Dependency[];
  /** A link's control (useLinkSelection), and the message about a refused link. */
  linkControl: ({ id: string } & At) | null;
  onCloseLinkControl: () => void;
  linkNotice: LinkNoticeState | null;
  onCloseLinkNotice: () => void;
  refuse: (title: string, message: string, at: At) => void;
  /** The event being edited, or the day a new one starts on (useChartEvents). */
  eventDialog: { event?: ProjectEvent; start?: string } | null;
  onCloseEventDialog: () => void;
  /** The task being edited. */
  editing: Task | undefined;
  setEditingId: (id: string | null) => void;
  /** The right-click menu and the dialogs it opens (useChartMenus). */
  menus: {
    menu: ChartMenuState | null;
    closeMenu: () => void;
    groupFromMenu: (id: string) => void;
    deleteFromMenu: (id: string) => void;
    createAt: (kind: 'task' | 'milestone' | 'group', day: string) => Promise<void>;
    pendingDelete: string[] | null;
    closeDelete: () => void;
    forgetChecked: (ids: string[]) => void;
    grouping: string[] | null;
    closeGrouping: () => void;
  };
}

/** What opens over the chart: a link's control and notice, the menus, and the dialogs. */
export default function ChartDialogs({
  tasks,
  dependencies,
  linkControl,
  onCloseLinkControl,
  linkNotice,
  onCloseLinkNotice,
  refuse,
  eventDialog,
  onCloseEventDialog,
  editing,
  setEditingId,
  menus,
}: ChartDialogsProps) {
  const controlLink = linkControl ? dependencies.find((link) => link.id === linkControl.id) : null;
  return (
    <>
      {linkControl && controlLink && (
        <LinkControl
          key={controlLink.id}
          control={{
            link: controlLink,
            fromName: tasks.find((task) => task.id === controlLink.fromTaskId)?.name ?? '',
            toName: tasks.find((task) => task.id === controlLink.toTaskId)?.name ?? '',
            x: linkControl.x,
            y: linkControl.y,
          }}
          onClose={onCloseLinkControl}
          onUpdate={(patch) =>
            void useAppStore
              .getState()
              .updateDependency(controlLink.id, patch)
              .then((message) => message && refuse('Link not changed.', message, linkControl))
          }
          onRemove={() =>
            void useAppStore
              .getState()
              .removeDependency(controlLink.id)
              .then((message) => message && refuse('Link not removed.', message, linkControl))
          }
        />
      )}
      {linkNotice && <LinkNotice notice={linkNotice} onClose={onCloseLinkNotice} />}

      {eventDialog && (
        <EventModal
          key={eventDialog.event?.id ?? `new-${eventDialog.start}`}
          event={eventDialog.event}
          start={eventDialog.start}
          onClose={onCloseEventDialog}
        />
      )}
      {editing && (
        <EditTaskModal key={editing.id} task={editing} onClose={() => setEditingId(null)} />
      )}

      <ChartMenu
        menu={menus.menu}
        onClose={menus.closeMenu}
        onEdit={setEditingId}
        onDuplicate={(id) => void useAppStore.getState().duplicateTask(id)}
        onGroup={menus.groupFromMenu}
        onDelete={menus.deleteFromMenu}
        onCreate={(kind, day) => void menus.createAt(kind, day)}
      />
      <DeleteTasksDialog
        ids={menus.pendingDelete}
        onClose={menus.closeDelete}
        onDone={menus.forgetChecked}
      />
      <GroupTasksDialog
        ids={menus.grouping}
        onClose={menus.closeGrouping}
        onDone={() => useAppStore.getState().setCheckedTaskIds([])}
      />
    </>
  );
}
