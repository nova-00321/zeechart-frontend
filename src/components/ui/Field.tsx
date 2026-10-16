import type { ReactNode } from 'react';

interface FieldProps {
  fieldId: string;
  hintId?: string;
  errorId?: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Label + control + hint + error, laid out with the `field*` classes. */
export default function Field({
  fieldId,
  hintId,
  errorId,
  label,
  hint,
  error,
  className = '',
  children,
}: FieldProps) {
  return (
    <div className={`field ${className}`}>
      {label && (
        <label htmlFor={fieldId} className="field-label">
          {label}
        </label>
      )}
      {children}
      {hint && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field-error">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
            <circle cx="8" cy="8" r="6.25" />
            <path d="M8 4.75v3.75M8 11h.01" strokeLinecap="round" />
          </svg>
          {error}
        </p>
      )}
    </div>
  );
}
