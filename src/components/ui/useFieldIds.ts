import { useId } from 'react';

interface Options {
  /** Use this id instead of a generated one. */
  id?: string;
  hasHint?: boolean;
  hasError?: boolean;
  /** Extra ids to keep in aria-describedby (from the caller's own props). */
  describedBy?: string;
}

/**
 * Ids that connect a control with its label, hint and error, so screen
 * readers announce them: <label htmlFor={fieldId}>, <p id={hintId}>,
 * and aria-describedby={describedBy} on the control.
 */
export function useFieldIds({ id, hasHint, hasError, describedBy }: Options) {
  const generated = useId();
  const fieldId = id ?? generated;
  const hintId = hasHint ? `${fieldId}-hint` : undefined;
  const errorId = hasError ? `${fieldId}-error` : undefined;
  const ids = [describedBy, hintId, errorId].filter(Boolean).join(' ');

  return { fieldId, hintId, errorId, describedBy: ids || undefined };
}
