import {
  CloseIcon,
  DownloadIcon,
  MoreIcon,
  PlusIcon,
  TrashIcon,
} from '../../../components/icons/icons';
import { Example, Section, Specimen } from './Specimen';

const SOLID = [
  'btn-primary',
  'btn-secondary',
  'btn-ghost',
  'btn-success',
  'btn-warning',
  'btn-danger',
];
const OUTLINE = [
  'btn-outline-primary',
  'btn-outline-success',
  'btn-outline-warning',
  'btn-outline-danger',
];

const label = (variant: string) =>
  variant
    .replace('btn-outline-', '')
    .replace('btn-', '')
    .replace(/^\w/, (c) => c.toUpperCase());

export default function ButtonsSection() {
  return (
    <Section
      id="buttons"
      title="Buttons"
      description={
        <>
          Combine <code className="font-mono">btn</code> with one color variant, and optionally a
          size and a shape. Class order doesn&apos;t matter, and regular Tailwind classes (
          <code className="font-mono">w-full</code>, <code className="font-mono">mt-2</code>…) still
          apply. Defined in <code className="font-mono">src/theme/buttons.css</code>.
        </>
      }
    >
      <Specimen
        title="Variants"
        component="<button>"
        classes={['btn', ...SOLID]}
        code={'<button type="button" className="btn btn-primary">Save</button>'}
      >
        {SOLID.map((variant) => (
          <Example key={variant} classes={`btn ${variant}`}>
            <button type="button" className={`btn ${variant}`}>
              {label(variant)}
            </button>
          </Example>
        ))}
      </Specimen>

      <Specimen
        title="Outline variants"
        component="<button>"
        classes={OUTLINE}
        code={'<button type="button" className="btn btn-outline-danger">Delete</button>'}
      >
        {OUTLINE.map((variant) => (
          <Example key={variant} classes={`btn ${variant}`}>
            <button type="button" className={`btn ${variant}`}>
              {label(variant)}
            </button>
          </Example>
        ))}
      </Specimen>

      <Specimen
        title="Sizes"
        component="<button>"
        classes={['btn-sm', 'btn-lg']}
        note="Heights come from the control tokens: control-sm 1.75rem · control 2.25rem · control-lg 2.5rem."
        code={'<button type="button" className="btn btn-secondary btn-sm">Small</button>'}
      >
        <Example classes="btn btn-primary btn-sm">
          <button type="button" className="btn btn-primary btn-sm">
            Small
          </button>
        </Example>
        <Example classes="btn btn-primary">
          <button type="button" className="btn btn-primary">
            Default
          </button>
        </Example>
        <Example classes="btn btn-primary btn-lg">
          <button type="button" className="btn btn-primary btn-lg">
            Large
          </button>
        </Example>
      </Specimen>

      <Specimen
        title="Shapes & with icon"
        component="<button>"
        classes={['btn-pill', 'btn-block']}
        note="Icons inside a button are sized to the text (1em) automatically."
        code={`<button type="button" className="btn btn-primary btn-pill btn-lg">
  <PlusIcon /> Add task
</button>`}
      >
        <Example classes="btn btn-primary btn-pill btn-lg">
          <button type="button" className="btn btn-primary btn-lg btn-pill">
            <PlusIcon /> Add task
          </button>
        </Example>
        <Example classes="btn btn-secondary">
          <button type="button" className="btn btn-secondary">
            <DownloadIcon /> Export
          </button>
        </Example>
        <div className="w-full max-w-xs">
          <Example classes="btn btn-secondary btn-block">
            <button type="button" className="btn btn-secondary btn-block">
              Full width
            </button>
          </Example>
        </div>
      </Specimen>

      <Specimen
        title="Icon buttons"
        component="<button>"
        classes={['btn-icon']}
        note={
          <>
            Square, works with every variant and size. Icon-only buttons <strong>must</strong> have
            an <code className="font-mono">aria-label</code> for screen readers.
          </>
        }
        code={`<button type="button" className="btn btn-ghost btn-icon" aria-label="Delete">
  <TrashIcon />
</button>`}
      >
        <Example classes="btn btn-primary btn-icon">
          <button type="button" className="btn btn-primary btn-icon" aria-label="Add">
            <PlusIcon />
          </button>
        </Example>
        <Example classes="btn btn-secondary btn-icon">
          <button type="button" className="btn btn-secondary btn-icon" aria-label="Download">
            <DownloadIcon />
          </button>
        </Example>
        <Example classes="btn btn-ghost btn-icon">
          <button type="button" className="btn btn-ghost btn-icon" aria-label="More actions">
            <MoreIcon />
          </button>
        </Example>
        <Example classes="btn btn-outline-danger btn-icon">
          <button type="button" className="btn btn-outline-danger btn-icon" aria-label="Delete">
            <TrashIcon />
          </button>
        </Example>
        <Example classes="btn btn-ghost btn-icon btn-sm">
          <button type="button" className="btn btn-sm btn-ghost btn-icon" aria-label="Close">
            <CloseIcon />
          </button>
        </Example>
        <Example classes="btn btn-primary btn-icon btn-pill btn-lg">
          <button
            type="button"
            className="btn btn-primary btn-lg btn-icon btn-pill"
            aria-label="Add task"
          >
            <PlusIcon />
          </button>
        </Example>
      </Specimen>

      <Specimen
        title="Link style & disabled"
        component="<button>"
        classes={['btn-link']}
        note={
          <>
            Disable with the <code className="font-mono">disabled</code> attribute, or{' '}
            <code className="font-mono">aria-disabled=&quot;true&quot;</code> on links. Hover has no
            effect while disabled.
          </>
        }
        code={'<button type="button" className="btn btn-primary" disabled>Saving…</button>'}
      >
        <Example classes="btn btn-link">
          <button type="button" className="btn btn-link">
            View details
          </button>
        </Example>
        <Example classes="btn btn-primary">
          <button type="button" className="btn btn-primary" disabled>
            Saving…
          </button>
        </Example>
        <Example classes="btn btn-secondary">
          <button type="button" className="btn btn-secondary" disabled>
            Export
          </button>
        </Example>
      </Specimen>
    </Section>
  );
}
