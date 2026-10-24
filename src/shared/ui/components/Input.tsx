import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import Field from './Field';
import { useFieldIds } from '../hooks/use-field-ids';

/*
 * Text input with optional label, hint and error message.
 *
 *   <Input label="Task name" hint="Shown on the chart." value={name} onChange={…} />
 *   <Input label="Project" error="Use at least 3 characters." … />
 *   <Input size="sm" aria-label="Search" placeholder="Search…" />
 *
 * Without label/hint/error it renders just the <input>. All normal input
 * props (type, value, onChange, disabled, required…) pass through.
 */

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: ReactNode;
  hint?: ReactNode;
  /** Error message: shown in red with an icon, and marks the input invalid. */
  error?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Class for the wrapper (label + input + messages), e.g. width. */
  fieldClassName?: string;
  ref?: Ref<HTMLInputElement>;
}

const SIZE_CLASS = { sm: 'input-sm', md: '', lg: 'input-lg' } as const;

export default function Input({
  label,
  hint,
  error,
  size = 'md',
  fieldClassName,
  className = '',
  id,
  ref,
  ...rest
}: InputProps) {
  const ids = useFieldIds({
    id,
    hasHint: Boolean(hint),
    hasError: Boolean(error),
    describedBy: rest['aria-describedby'],
  });

  const input = (
    <input
      {...rest}
      ref={ref}
      id={ids.fieldId}
      aria-invalid={error ? true : rest['aria-invalid']}
      aria-describedby={ids.describedBy}
      className={`input ${SIZE_CLASS[size]} ${className}`}
    />
  );

  if (!label && !hint && !error) return input;

  return (
    <Field {...ids} label={label} hint={hint} error={error} className={fieldClassName}>
      {input}
    </Field>
  );
}
