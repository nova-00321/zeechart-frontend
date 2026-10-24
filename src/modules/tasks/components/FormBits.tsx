import type { ReactNode } from 'react';

/** A small labelled block, the way the dialog's fields are titled. */
export function Labelled({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="field-label">{label}</span>
      {children}
    </div>
  );
}

/** A choice of one, drawn as a row of pill buttons. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  pressed,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  /** Classes for the chosen option. */
  pressed: (value: T) => string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-label font-semibold transition-colors ${
              on
                ? pressed(option.value)
                : 'border-transparent bg-field text-ink-muted hover:text-ink'
            }`}
            onClick={() => onChange(option.value)}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
