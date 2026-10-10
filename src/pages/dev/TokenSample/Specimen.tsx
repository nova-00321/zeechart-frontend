import { useState, type ReactNode } from 'react';

/** Small "copy to clipboard" button with inline confirmation. */
export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="btn btn-sm btn-ghost"
      aria-label={`${label}: ${text}`}
    >
      {copied ? 'Copied' : label}
    </button>
  );
}

/** Class names rendered as a copyable code chip. */
export function ClassChip({ classes }: { classes: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(classes);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      title="Copy class names"
      className="cursor-pointer rounded-md bg-field px-1.5 py-0.5 text-left font-mono text-caption break-all text-ink-body transition-colors duration-150 hover:bg-hover hover:text-accent-strong"
    >
      {copied ? 'Copied' : classes}
    </button>
  );
}

interface SpecimenProps {
  title: string;
  /** Component or element name, e.g. "<button>" or "<Dropdown>". */
  component: string;
  /** Class names the component uses (shown as copyable chips). */
  classes?: string[];
  /** Usage snippet. */
  code?: string;
  note?: ReactNode;
  children: ReactNode;
}

/** One documented example: live preview + component name + classes + snippet. */
export function Specimen({ title, component, classes = [], code, note, children }: SpecimenProps) {
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-card-x py-2.5">
        <h3 className="text-body font-semibold text-ink">{title}</h3>
        <code className="font-mono text-caption text-accent-strong">{component}</code>
      </header>
      <div className="flex flex-wrap items-center gap-3 px-card-x py-5">{children}</div>
      {(classes.length > 0 || code || note) && (
        <footer className="flex flex-col gap-2 border-t border-line bg-page/50 px-card-x py-3">
          {note && <p className="text-caption text-ink-muted">{note}</p>}
          {classes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 field-label">Classes</span>
              {classes.map((cls) => (
                <ClassChip key={cls} classes={cls} />
              ))}
            </div>
          )}
          {code && (
            <div className="flex items-start gap-2">
              <pre className="flex-1 overflow-x-auto rounded-lg bg-field px-3 py-2 font-mono text-caption text-ink-body">
                {code}
              </pre>
              <CopyButton text={code} />
            </div>
          )}
        </footer>
      )}
    </article>
  );
}

/** A live example with its own class names underneath. */
export function Example({ classes, children }: { classes: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      {children}
      <ClassChip classes={classes} />
    </div>
  );
}

/** Section wrapper with an anchor id for the page nav. */
export function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-20 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-title text-ink">{title}</h2>
        {description && <p className="max-w-2xl text-body text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}
