import { useState } from 'react';
import Input from '../../shared/ui/components/Input';
import { Example, Section, Specimen } from './Specimen';

export default function InputsSection() {
  const [project, setProject] = useState('Ro');
  const tooShort = project.length > 0 && project.length < 3;

  return (
    <Section
      id="inputs"
      title="Input"
      description={
        <>
          React component <code className="font-mono">src/shared/ui/Input.tsx</code>: label, hint
          and error are connected for screen readers automatically. It's built on the{' '}
          <code className="font-mono">input</code> class (
          <code className="font-mono">src/shared/theme/forms.css</code>), which also works on plain{' '}
          <code className="font-mono">&lt;input&gt;</code>,{' '}
          <code className="font-mono">&lt;select&gt;</code> and{' '}
          <code className="font-mono">&lt;textarea&gt;</code>.
        </>
      }
    >
      <Specimen
        title="Label and hint"
        component="<Input label hint>"
        classes={['field', 'field-label', 'input', 'field-hint']}
        code={
          '<Input label="Task name" hint="Shown on the chart bar." placeholder="e.g. Design review" />'
        }
      >
        <Input
          label="Task name"
          hint="Shown on the chart bar."
          placeholder="e.g. Design review"
          fieldClassName="w-full max-w-sm"
        />
      </Specimen>

      <Specimen
        title="Validation error"
        component="<Input error>"
        classes={['field-error']}
        note="Edit the value: under 3 characters shows the error. The input gets aria-invalid and the message is linked with aria-describedby."
        code={`<Input
  label="Project name"
  value={name}
  onChange={(e) => setName(e.target.value)}
  error={name.length < 3 ? 'Use at least 3 characters.' : undefined}
/>`}
      >
        <Input
          label="Project name"
          value={project}
          onChange={(event) => setProject(event.target.value)}
          error={tooShort ? 'Use at least 3 characters.' : undefined}
          fieldClassName="w-full max-w-sm"
        />
      </Specimen>

      <Specimen
        title="Sizes"
        component="<Input size>"
        classes={['input-sm', 'input-lg']}
        code={'<Input size="sm" aria-label="Search tasks" placeholder="Search…" />'}
      >
        <Example classes="input input-sm">
          <div className="w-56">
            <Input size="sm" aria-label="Small example" placeholder="Small" />
          </div>
        </Example>
        <Example classes="input">
          <div className="w-56">
            <Input aria-label="Default example" placeholder="Default" />
          </div>
        </Example>
        <Example classes="input input-lg">
          <div className="w-56">
            <Input size="lg" aria-label="Large example" placeholder="Large" />
          </div>
        </Example>
      </Specimen>

      <Specimen
        title="Plain elements & states"
        component="<input> · <select> · <textarea>"
        classes={['input']}
        note="Class only, no React component needed. Disabled and read-only use the normal HTML attributes."
        code={'<select className="input">…</select>\n<textarea className="input" rows={3} />'}
      >
        <div className="grid w-full max-w-2xl gap-3 sm:grid-cols-2">
          <select className="input" aria-label="Priority">
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
          <input className="input" aria-label="Disabled example" placeholder="Disabled" disabled />
          <input
            className="input"
            aria-label="Read-only example"
            value="Read-only value"
            readOnly
          />
          <textarea className="input" aria-label="Notes" rows={3} placeholder="Notes…" />
        </div>
      </Specimen>
    </Section>
  );
}
