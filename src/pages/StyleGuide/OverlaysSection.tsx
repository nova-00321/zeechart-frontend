import { useState } from 'react';
import ContextMenu from '../../shared/ui/components/ContextMenu';
import Modal from '../../shared/ui/components/Modal';
import Tooltip from '../../shared/ui/components/Tooltip';
import { toast } from '../../shared/store/toast-store';
import { CopyIcon, PlusIcon, TrashIcon } from '../../shared/icons/icons';
import { Section, Specimen } from './Specimen';

export default function OverlaysSection() {
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showDone, setShowDone] = useState(true);

  return (
    <Section
      id="overlays"
      title="Modal, Context menu, Tooltip, Toast"
      description={
        <>
          React components in <code className="font-mono">src/shared/ui/</code> built on Radix.
          Layers stack menus 200 · dialogs 300 · tooltips 400 · popovers 3000 · toasts 5000. Styles
          live in <code className="font-mono">src/shared/theme/overlays.css</code>.
        </>
      }
    >
      <Specimen
        title="Modal (uncontrolled, with trigger)"
        component="<Modal>"
        classes={[
          'dialog-overlay',
          'surface-dialog',
          'dialog-title',
          'dialog-description',
          'dialog-footer',
        ]}
        note="Focus is trapped inside, Esc or a click outside closes, and focus returns to the trigger."
        code={`<Modal
  trigger={<button className="btn btn-primary">New task</button>}
  title="New task"
  description="Give the task a name."
  footer={
    <>
      <Modal.Close asChild><button className="btn btn-secondary">Cancel</button></Modal.Close>
      <Modal.Close asChild><button className="btn btn-primary">Create</button></Modal.Close>
    </>
  }
>
  <input className="…" placeholder="Task name" />
</Modal>`}
      >
        <Modal
          trigger={
            <button type="button" className="btn btn-primary">
              <PlusIcon /> New task
            </button>
          }
          title="New task"
          description="Give the task a name."
          footer={
            <>
              <Modal.Close asChild>
                <button type="button" className="btn btn-secondary">
                  Cancel
                </button>
              </Modal.Close>
              <Modal.Close asChild>
                <button type="button" className="btn btn-primary">
                  Create
                </button>
              </Modal.Close>
            </>
          }
        >
          <label className="flex flex-col gap-1">
            <span className="field-label">Task name</span>
            <input
              className="h-control rounded-lg border border-line-strong bg-field px-2.5 text-body text-ink transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-ink-muted hover:border-ink-faint focus:border-focus focus:ring-3 focus:ring-accent-soft"
              placeholder="e.g. Design review"
            />
          </label>
        </Modal>
      </Specimen>

      <Specimen
        title="Modal (controlled, confirm)"
        component='<Modal open onOpenChange size="sm">'
        note="Controlled from state, so it can be opened from anywhere, such as a menu item."
        code={`const [open, setOpen] = useState(false);

<Modal open={open} onOpenChange={setOpen} size="sm" title="Delete task?" description="This cannot be undone." footer={…} />`}
      >
        <button
          type="button"
          className="btn btn-outline-danger"
          onClick={() => setConfirmOpen(true)}
        >
          <TrashIcon /> Delete task…
        </button>
        <Modal
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          size="sm"
          title="Delete task?"
          description="This cannot be undone."
          footer={
            <>
              <Modal.Close asChild>
                <button type="button" className="btn btn-secondary">
                  Cancel
                </button>
              </Modal.Close>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setLastAction('Delete confirmed');
                  setConfirmOpen(false);
                }}
              >
                Delete
              </button>
            </>
          }
        />
      </Specimen>

      <Specimen
        title="Context menu"
        component="<ContextMenu> + <ContextMenu.Item>"
        classes={['surface-menu', 'menu-item', 'menu-item-danger', 'menu-separator']}
        note={
          lastAction
            ? `Last action: ${lastAction}`
            : 'Right-click (or long-press) the area. Shift+F10 / the Menu key works too.'
        }
        code={`<ContextMenu
  areaClassName="block"
  menu={
    <>
      <ContextMenu.Item icon={<CopyIcon />} shortcut="Ctrl+D" onSelect={duplicate}>Duplicate</ContextMenu.Item>
      <ContextMenu.CheckboxItem checked={showDone} onCheckedChange={setShowDone}>Show completed</ContextMenu.CheckboxItem>
      <ContextMenu.Separator />
      <ContextMenu.Item danger icon={<TrashIcon />} onSelect={remove}>Delete</ContextMenu.Item>
    </>
  }
>
  <div>Right-click me</div>
</ContextMenu>`}
      >
        <ContextMenu
          areaClassName="block w-full"
          menu={
            <>
              <ContextMenu.Label>Task</ContextMenu.Label>
              <ContextMenu.Item
                icon={<CopyIcon />}
                shortcut="Ctrl+D"
                onSelect={() => setLastAction('Duplicate')}
              >
                Duplicate
              </ContextMenu.Item>
              <ContextMenu.CheckboxItem checked={showDone} onCheckedChange={setShowDone}>
                Show completed
              </ContextMenu.CheckboxItem>
              <ContextMenu.Item disabled>Move to project…</ContextMenu.Item>
              <ContextMenu.Separator />
              <ContextMenu.Item
                danger
                icon={<TrashIcon />}
                onSelect={() => setLastAction('Delete')}
              >
                Delete
              </ContextMenu.Item>
            </>
          }
        >
          <div className="flex h-24 w-full items-center justify-center rounded-lg border border-dashed border-line-strong bg-field text-body text-ink-muted">
            Right-click here · completed tasks {showDone ? 'shown' : 'hidden'}
          </div>
        </ContextMenu>
      </Specimen>

      <Specimen
        title="Tooltip"
        component="<Tooltip>"
        classes={['surface-tooltip', 'tooltip-arrow']}
        note="Shows on hover and keyboard focus after a short delay. Keep an aria-label on icon-only buttons."
        code={`<Tooltip content="Delete task" side="bottom">
  <button className="btn btn-ghost btn-icon" aria-label="Delete task"><TrashIcon /></button>
</Tooltip>`}
      >
        <Tooltip content="Add a task">
          <button type="button" className="btn btn-secondary btn-icon" aria-label="Add a task">
            <PlusIcon />
          </button>
        </Tooltip>
        <Tooltip content="Duplicate" side="bottom">
          <button type="button" className="btn btn-secondary btn-icon" aria-label="Duplicate">
            <CopyIcon />
          </button>
        </Tooltip>
        <Tooltip content="Delete task" side="right">
          <button type="button" className="btn btn-secondary btn-icon" aria-label="Delete task">
            <TrashIcon />
          </button>
        </Tooltip>
      </Specimen>

      <Specimen
        title="Toast"
        component="toast.success / error / info  +  <Toaster>"
        classes={['surface-toast', 'toast-viewport', 'toast-title', 'toast-description']}
        note="Appears bottom-right, stays 4s (errors 8s), pauses on hover or focus, swipe right or press Esc to dismiss, F8 jumps to the stack. <Toaster /> is mounted once in App.tsx."
        code={`import { toast } from '../store/toast-store';

toast.success('Project created', { description: '“Website redesign” is ready.' });
toast.error("Couldn't load projects", {
  description: 'Check that the backend is running.',
  action: { label: 'Retry', onClick: reload },
});
toast.info('Draft saved');`}
      >
        <button
          type="button"
          className="btn btn-success"
          onClick={() =>
            toast.success('Project created', { description: '“Website redesign” is ready.' })
          }
        >
          Success
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() =>
            toast.error("Couldn't load projects", {
              description: 'Check that the backend is running.',
              action: { label: 'Retry', onClick: () => toast.info('Retrying…') },
            })
          }
        >
          Error with action
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => toast.info('Draft saved')}
        >
          Info
        </button>
      </Specimen>
    </Section>
  );
}
