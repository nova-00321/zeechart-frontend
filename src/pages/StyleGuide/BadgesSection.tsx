import { Example, Section, Specimen } from './Specimen';

const COLORS = ['badge-neutral', 'badge-accent', 'badge-success', 'badge-warning', 'badge-danger'];

const LABELS: Record<string, string> = {
  'badge-neutral': 'Draft',
  'badge-accent': 'New',
  'badge-success': 'Done',
  'badge-warning': 'At risk',
  'badge-danger': 'Overdue',
};

export default function BadgesSection() {
  return (
    <Section
      id="badges"
      title="Badges"
      description={
        <>
          Small status and count labels: <code className="font-mono">badge</code> + one color, with
          optional <code className="font-mono">badge-solid</code>,{' '}
          <code className="font-mono">badge-dot</code> and{' '}
          <code className="font-mono">badge-sm</code>. The text must say what the status is; color
          is never the only signal. Defined in{' '}
          <code className="font-mono">src/shared/theme/badges.css</code>.
        </>
      }
    >
      <Specimen
        title="Soft (default)"
        component="<span>"
        classes={['badge', ...COLORS]}
        code={'<span className="badge badge-success">Done</span>'}
      >
        {COLORS.map((color) => (
          <Example key={color} classes={`badge ${color}`}>
            <span className={`badge ${color}`}>{LABELS[color]}</span>
          </Example>
        ))}
      </Specimen>

      <Specimen
        title="Solid"
        component="<span>"
        classes={['badge-solid']}
        note="For counts or strong emphasis."
        code={'<span className="badge badge-danger badge-solid">3</span>'}
      >
        {COLORS.map((color) => (
          <Example key={color} classes={`badge ${color} badge-solid`}>
            <span className={`badge ${color} badge-solid`}>{LABELS[color]}</span>
          </Example>
        ))}
        <Example classes="badge badge-danger badge-solid">
          <span className="badge badge-danger badge-solid">3</span>
        </Example>
      </Specimen>

      <Specimen
        title="Dot & small"
        component="<span>"
        classes={['badge-dot', 'badge-sm']}
        note="badge-dot adds a leading status dot; badge-sm is the compact priority-chip size."
        code={'<span className="badge badge-warning badge-dot">Medium</span>'}
      >
        <Example classes="badge badge-danger badge-dot">
          <span className="badge badge-dot badge-danger">High</span>
        </Example>
        <Example classes="badge badge-warning badge-dot">
          <span className="badge badge-dot badge-warning">Medium</span>
        </Example>
        <Example classes="badge badge-success badge-dot">
          <span className="badge badge-dot badge-success">Low</span>
        </Example>
        <Example classes="badge badge-neutral badge-sm">
          <span className="badge badge-sm badge-neutral">v1.2</span>
        </Example>
        <Example classes="badge badge-danger badge-dot badge-sm">
          <span className="badge badge-dot badge-sm badge-danger">High</span>
        </Example>
      </Specimen>
    </Section>
  );
}
