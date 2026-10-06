import BadgesSection from './BadgesSection';
import ButtonsSection from './ButtonsSection';
import ColorTokens from './ColorTokens';
import DropdownsSection from './DropdownsSection';
import OverlaysSection from './OverlaysSection';
import { Section, Specimen } from './Specimen';
import { useThemeMode, type ThemeChoice } from './useThemeMode';

const NAV = [
  { id: 'colors', label: 'Colors' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'badges', label: 'Badges' },
  { id: 'dropdowns', label: 'Dropdown' },
  { id: 'overlays', label: 'Modal & Tooltip' },
  { id: 'other', label: 'Other' },
];

const THEME_CHOICES: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

// Design-system reference: color tokens with live values, and every shared
// component with its component name, class names and a usage snippet.
const TokenSample = () => {
  const { choice, setChoice, resolved } = useThemeMode();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 border-b border-line bg-page/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-gutter py-2.5">
          <h1 className="text-title text-ink">
            Zee<span className="text-accent-strong">Chart</span>{' '}
            <span className="text-body font-normal text-ink-muted">design tokens</span>
          </h1>
          <nav aria-label="Sections" className="flex flex-wrap gap-1">
            {NAV.map((item) => (
              <a key={item.id} href={`#${item.id}`} className="btn btn-sm btn-ghost">
                {item.label}
              </a>
            ))}
          </nav>
          <div
            role="group"
            aria-label="Color mode"
            className="ml-auto flex rounded-lg border border-line bg-field p-0.5"
          >
            {THEME_CHOICES.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={choice === option.value}
                onClick={() => setChoice(option.value)}
                className={`btn btn-sm ${choice === option.value ? 'btn-primary' : 'btn-ghost'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-gutter py-8">
        <Section
          id="colors"
          title="Color tokens"
          description={
            <>
              Every color token from <code className="font-mono">src/styles/theme.css</code>. Use
              the name with any Tailwind color utility (<code className="font-mono">bg-</code>,{' '}
              <code className="font-mono">text-</code>, <code className="font-mono">border-</code>,{' '}
              <code className="font-mono">fill-</code>…). Click a name to copy it. Switch the mode
              in the header to see the other values.
            </>
          }
        >
          <ColorTokens mode={resolved} />
        </Section>

        <ButtonsSection />
        <BadgesSection />
        <DropdownsSection />
        <OverlaysSection />

        <Section
          id="other"
          title="Other patterns"
          description="Patterns used today that aren't components yet."
        >
          <Specimen
            title="Feedback messages"
            component="<p>"
            classes={[
              'border-success-line bg-success-soft text-success',
              'border-warning-line bg-warning-soft text-warning',
              'border-danger-line bg-danger-soft text-danger',
            ]}
            note="Always start with an icon or word that states the meaning."
          >
            <div className="flex w-full flex-col gap-2">
              <p className="rounded-lg border border-success-line bg-success-soft px-3 py-2 text-caption text-success">
                ✓ Success: chart saved
              </p>
              <p className="rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-caption text-warning">
                ! Warning: unsaved changes
              </p>
              <p className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-caption text-danger">
                ✕ Error: export failed
              </p>
            </div>
          </Specimen>

          <Specimen
            title="Text input (current style)"
            component="<input>"
            note="Will become an `input` utility class in the next round."
          >
            <label className="flex w-full max-w-sm flex-col gap-1">
              <span className="field-label">Task name</span>
              <input
                className="h-control rounded-lg border border-line-strong bg-field px-2.5 text-body text-ink transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-ink-muted hover:border-ink-faint focus:border-focus focus:ring-3 focus:ring-accent-soft"
                placeholder="e.g. Design review"
              />
            </label>
          </Specimen>

          <Specimen
            title="Card & labels"
            component="<section>"
            classes={[
              'rounded-xl border border-line bg-card px-card-x py-card-y shadow-card',
              'section-label',
              'field-label',
            ]}
          >
            <section className="flex w-full max-w-sm flex-col gap-2 rounded-xl border border-line bg-card px-card-x py-card-y shadow-card">
              <h4 className="section-label">Section label</h4>
              <span className="field-label">Field label</span>
              <p className="text-body text-ink-body">Body text in ink-body.</p>
              <p className="text-caption text-ink-muted">Caption in ink-muted.</p>
            </section>
          </Specimen>
        </Section>
      </main>
    </div>
  );
};

export default TokenSample;
