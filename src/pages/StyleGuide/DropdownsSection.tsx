import { useState } from 'react';
import Dropdown from '../../shared/ui/components/Dropdown';
import {
  ChevronDownIcon,
  CopyIcon,
  DownloadIcon,
  MoreIcon,
  TrashIcon,
} from '../../shared/icons/icons';
import { Section, Specimen } from './Specimen';

const MENU_CLASSES = [
  'surface-menu',
  'menu-item',
  'menu-item-danger',
  'menu-label',
  'menu-separator',
  'menu-shortcut',
];

export default function DropdownsSection() {
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [view, setView] = useState({ weekends: true, today: true, progress: false });

  return (
    <Section
      id="dropdowns"
      title="Dropdown"
      description={
        <>
          React component <code className="font-mono">src/shared/ui/Dropdown.tsx</code> (Radix
          DropdownMenu). Keyboard: Enter / Space / ↓ opens, arrow keys move, type to jump, Esc
          closes and returns focus to the trigger. Menu classes live in{' '}
          <code className="font-mono">src/shared/theme/overlays.css</code> and are shared with
          future context menus and selects.
        </>
      }
    >
      <Specimen
        title="Basic"
        component="<Dropdown> + <Dropdown.Item>"
        classes={MENU_CLASSES.slice(0, 2)}
        code={`<Dropdown trigger={<button className="btn btn-secondary">Export</button>}>
  <Dropdown.Item onSelect={() => exportAs('png')}>PNG image</Dropdown.Item>
  <Dropdown.Item onSelect={() => exportAs('pdf')}>PDF document</Dropdown.Item>
</Dropdown>`}
        note={lastAction ? `Last selected: ${lastAction}` : 'Pick an item to see onSelect fire.'}
      >
        <Dropdown
          trigger={
            <button type="button" className="btn btn-secondary">
              <DownloadIcon /> Export <ChevronDownIcon />
            </button>
          }
        >
          <Dropdown.Item onSelect={() => setLastAction('PNG image')}>PNG image</Dropdown.Item>
          <Dropdown.Item onSelect={() => setLastAction('PDF document')}>PDF document</Dropdown.Item>
          <Dropdown.Item onSelect={() => setLastAction('CSV data')}>CSV data</Dropdown.Item>
        </Dropdown>
      </Specimen>

      <Specimen
        title="Labels, icons, shortcuts, danger & disabled"
        component="<Dropdown.Label> · <Dropdown.Separator> · <Dropdown.Item danger | disabled | shortcut | icon>"
        classes={MENU_CLASSES}
        code={`<Dropdown align="end" trigger={<button className="btn btn-ghost btn-icon" aria-label="Task actions"><MoreIcon /></button>}>
  <Dropdown.Label>Task</Dropdown.Label>
  <Dropdown.Item icon={<CopyIcon />} shortcut="Ctrl+D" onSelect={duplicate}>Duplicate</Dropdown.Item>
  <Dropdown.Item disabled>Move to project…</Dropdown.Item>
  <Dropdown.Separator />
  <Dropdown.Item danger icon={<TrashIcon />} onSelect={remove}>Delete</Dropdown.Item>
</Dropdown>`}
      >
        <Dropdown
          align="end"
          trigger={
            <button type="button" className="btn btn-ghost btn-icon" aria-label="Task actions">
              <MoreIcon />
            </button>
          }
        >
          <Dropdown.Label>Task</Dropdown.Label>
          <Dropdown.Item
            icon={<CopyIcon />}
            shortcut="Ctrl+D"
            onSelect={() => setLastAction('Duplicate')}
          >
            Duplicate
          </Dropdown.Item>
          <Dropdown.Item disabled>Move to project…</Dropdown.Item>
          <Dropdown.Separator />
          <Dropdown.Item danger icon={<TrashIcon />} onSelect={() => setLastAction('Delete')}>
            Delete
          </Dropdown.Item>
        </Dropdown>
        <span className="text-caption text-ink-muted">
          ← icon-button trigger, menu aligned to end
        </span>
      </Specimen>

      <Specimen
        title="Checkbox items"
        component="<Dropdown.CheckboxItem>"
        classes={['menu-item']}
        note={`The menu stays open while toggling. Current: ${Object.entries(view)
          .filter(([, on]) => on)
          .map(([key]) => key)
          .join(', ')}`}
        code={`<Dropdown.CheckboxItem checked={showWeekends} onCheckedChange={setShowWeekends}>
  Show weekends
</Dropdown.CheckboxItem>`}
      >
        <Dropdown
          trigger={
            <button type="button" className="btn btn-secondary btn-sm">
              View <ChevronDownIcon />
            </button>
          }
        >
          <Dropdown.Label>Show on chart</Dropdown.Label>
          <Dropdown.CheckboxItem
            checked={view.weekends}
            onCheckedChange={(on) => setView((v) => ({ ...v, weekends: on }))}
          >
            Weekends
          </Dropdown.CheckboxItem>
          <Dropdown.CheckboxItem
            checked={view.today}
            onCheckedChange={(on) => setView((v) => ({ ...v, today: on }))}
          >
            Today line
          </Dropdown.CheckboxItem>
          <Dropdown.CheckboxItem
            checked={view.progress}
            onCheckedChange={(on) => setView((v) => ({ ...v, progress: on }))}
          >
            Progress bars
          </Dropdown.CheckboxItem>
        </Dropdown>
      </Specimen>
    </Section>
  );
}
