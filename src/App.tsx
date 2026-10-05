import { CHART_SERIES } from './theme/chart';

// Shared interaction classes (no background: each card sets its own).
const card =
  'rounded-xl border border-line px-card-x py-card-y shadow-card transition-[box-shadow,border-color] duration-200 hover:border-line-strong hover:shadow-card-hover';
const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

// Temporary token preview. Replace with the real app shell.
function App() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-4 px-gutter py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-title text-ink">
          Zee<span className="text-seq-700">Chart</span>
        </h1>

        {/* Hover menu: shows the floating-layer shadow (shadow-menu). */}
        <div className="group relative">
          <button
            className={`h-control-sm cursor-pointer rounded-md px-2 text-control text-ink-muted transition-colors duration-150 hover:bg-hover hover:text-accent-strong ${focusRing}`}
          >
            Menu ▾
          </button>
          <div className="invisible absolute right-0 z-20 mt-1 w-40 rounded-lg border border-line bg-elevated p-1 opacity-0 shadow-menu transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
            {['Save', 'Load', 'Export'].map((item) => (
              <button
                key={item}
                className={`w-full cursor-pointer rounded-md px-2.5 py-1.5 text-left text-body text-ink-body transition-colors duration-100 hover:bg-hover hover:text-ink ${focusRing}`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className={`flex flex-col gap-3 bg-card ${card}`}>
        <h2 className="section-label">New task</h2>
        <label className="flex flex-col gap-1">
          <span className="field-label">Task name</span>
          <input
            className="h-control rounded-lg border border-line-strong bg-field px-2.5 text-body text-ink transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-ink-muted hover:border-ink-faint focus:border-focus focus:ring-3 focus:ring-accent-soft"
            placeholder="e.g. Design review"
          />
        </label>
        <div className="flex gap-2">
          <button
            className={`h-control-lg cursor-pointer rounded-full bg-accent px-4 text-control font-semibold text-on-accent shadow-accent transition-[background-color,box-shadow] duration-150 hover:bg-accent-strong hover:shadow-accent-hover active:shadow-accent ${focusRing}`}
          >
            Add task
          </button>
          <button
            className={`h-control cursor-pointer rounded-lg border border-line-strong bg-field px-4 text-control text-ink transition-colors duration-150 hover:border-accent hover:bg-hover hover:text-accent-strong active:bg-accent-soft ${focusRing}`}
          >
            Export
          </button>
        </div>
      </section>

      <section className={`flex flex-col gap-2 bg-card ${card}`}>
        <h2 className="section-label">Feedback</h2>
        <p className="rounded-lg border border-success-line bg-success-soft px-3 py-2 text-caption text-success">
          ✓ Success: chart saved
        </p>
        <p className="rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-caption text-warning">
          ! Warning: unsaved changes
        </p>
        <p className="rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-caption text-danger">
          ✕ Error: export failed
        </p>
      </section>

      <section className={`flex flex-col gap-2 bg-chart-bg ${card}`}>
        <h2 className="section-label">Chart series</h2>
        <div className="flex gap-2">
          {CHART_SERIES.map((color, i) => (
            // Swatch with tooltip: shows shadow-tooltip.
            <span key={color} className="group relative">
              <span className="block size-control rounded-md" style={{ backgroundColor: color }} />
              <span className="pointer-events-none absolute top-full left-1/2 z-10 mt-1.5 -translate-x-1/2 rounded-md bg-elevated px-2.5 py-1 text-caption whitespace-nowrap text-ink opacity-0 shadow-tooltip transition-opacity duration-150 group-hover:opacity-100">
                chart-{i + 1}
              </span>
            </span>
          ))}
        </div>
        <p className="mt-6 text-caption text-ink-muted">
          Body text in <span className="text-ink-body">ink-body</span>, captions in ink-muted.
        </p>
      </section>
    </main>
  );
}

export default App;
