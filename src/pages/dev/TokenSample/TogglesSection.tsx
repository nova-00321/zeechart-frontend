import { useState } from 'react';
import { Toggle } from '../../../components/ui/Toggle';
import { Section, Specimen } from './Specimen';

export default function TogglesSection() {
  const [weekends, setWeekends] = useState(true);
  const [snap, setSnap] = useState(false);
  const [locked, setLocked] = useState(false);

  return (
    <Section
      id="toggles"
      title="Toggle"
      description={
        <>
          React component <code className="font-mono">src/components/ui/Toggle.tsx</code> (Radix
          Switch). Space or Enter toggles it, and screen readers announce on/off. Use it for
          settings that apply immediately.
        </>
      }
    >
      <Specimen
        title="With label and description"
        component="<Toggle label description>"
        classes={['switch', 'switch-thumb']}
        note={`Weekends: ${weekends ? 'on' : 'off'} · Snap: ${snap ? 'on' : 'off'}`}
        code={`<Toggle
  label="Show weekends"
  description="Shade Saturdays and Sundays on the timeline."
  checked={showWeekends}
  onCheckedChange={setShowWeekends}
/>`}
      >
        <div className="flex flex-col gap-4">
          <Toggle
            label="Show weekends"
            description="Shade Saturdays and Sundays on the timeline."
            checked={weekends}
            onCheckedChange={setWeekends}
          />
          <Toggle label="Snap to days" checked={snap} onCheckedChange={setSnap} />
        </div>
      </Specimen>

      <Specimen
        title="Without visible label · disabled"
        component="<Toggle aria-label> · <Toggle disabled>"
        note="No visible label? Pass aria-label, or screen readers just hear 'switch'."
        code={'<Toggle aria-label="Lock chart" checked={locked} onCheckedChange={setLocked} />'}
      >
        <Toggle aria-label="Lock chart" checked={locked} onCheckedChange={setLocked} />
        <Toggle label="Disabled (off)" checked={false} onCheckedChange={() => {}} disabled />
        <Toggle label="Disabled (on)" checked onCheckedChange={() => {}} disabled />
      </Specimen>
    </Section>
  );
}
