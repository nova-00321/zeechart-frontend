import { useState } from 'react';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_TYPE_OPTIONS,
  type TaskPriority,
  type TaskType,
} from '../../../api/task-options';
import { ColorPalette } from '../../../components/ui/ColorPalette';
import { Select } from '../../../components/ui/Select';
import { DEFAULT_TASK_COLOR, TASK_COLORS } from '../../../theme/task-colors';
import { Section, Specimen } from './Specimen';

export default function SelectsSection() {
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [type, setType] = useState<TaskType>('task');
  const [color, setColor] = useState(DEFAULT_TASK_COLOR);

  return (
    <Section
      id="selects"
      title="Select & color palette"
      description={
        <>
          React components <code className="font-mono">src/components/ui/Select.tsx</code> (Radix
          Select) and <code className="font-mono">ColorPalette.tsx</code> (Radix RadioGroup). Use{' '}
          <code className="font-mono">Select</code> for a form field that shows its chosen value;
          use <code className="font-mono">Dropdown</code> for a menu of actions. Arrow keys, Home,
          End and typing move through the options; Esc closes and returns focus.
        </>
      }
    >
      <Specimen
        title="Select"
        component="<Select label options value onValueChange>"
        classes={['input', 'surface-menu', 'menu-item']}
        note={`Priority: ${priority} · Type: ${type}`}
        code={`<Select
  label="Priority"
  value={priority}
  onValueChange={setPriority}
  options={[
    { value: 'low', label: 'Low' },
    { value: 'high', label: 'High' },
  ]}
/>`}
      >
        <div className="grid w-full max-w-md gap-3 sm:grid-cols-2">
          <Select
            label="Priority"
            value={priority}
            onValueChange={setPriority}
            options={TASK_PRIORITY_OPTIONS}
          />
          <Select label="Type" value={type} onValueChange={setType} options={TASK_TYPE_OPTIONS} />
        </div>
      </Specimen>

      <Specimen
        title="Hint · error · disabled · no visible label"
        component="<Select hint | error | disabled | aria-label>"
        note="Without a visible label, pass aria-label so screen readers can name the field."
      >
        <div className="grid w-full max-w-md gap-3 sm:grid-cols-2">
          <Select
            label="With a hint"
            hint="Shown under the field."
            value={priority}
            onValueChange={setPriority}
            options={TASK_PRIORITY_OPTIONS}
          />
          <Select
            label="With an error"
            error="Choose a different priority."
            value={priority}
            onValueChange={setPriority}
            options={TASK_PRIORITY_OPTIONS}
          />
          <Select
            label="Disabled"
            disabled
            value={type}
            onValueChange={setType}
            options={TASK_TYPE_OPTIONS}
          />
          <Select
            aria-label="Priority, no visible label"
            value={priority}
            onValueChange={setPriority}
            options={TASK_PRIORITY_OPTIONS}
          />
        </div>
      </Specimen>

      <Specimen
        title="Color palette"
        component="<ColorPalette colors value onValueChange>"
        classes={['swatch']}
        note={`Chosen: ${TASK_COLORS.find((item) => item.value === color)?.name ?? color} (${color}). One Tab stop; arrow keys move the choice. The chosen swatch has a ring, and every swatch is named for screen readers.`}
        code={`import { TASK_COLORS } from '../theme/task-colors';

<ColorPalette label="Color" colors={TASK_COLORS} value={color} onValueChange={setColor} />`}
      >
        <ColorPalette label="Color" colors={TASK_COLORS} value={color} onValueChange={setColor} />
      </Specimen>
    </Section>
  );
}
