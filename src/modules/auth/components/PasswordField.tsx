import { useState, type InputHTMLAttributes, type Ref } from 'react';
import Field from '../../../shared/ui/components/Field';
import { useFieldIds } from '../../../shared/ui/hooks/use-field-ids';
import { EyeIcon, EyeOffIcon } from '../../../shared/icons/icons';

/** A password input with a show / hide button inside it, and the usual label, hint and error. */
export default function PasswordField({
  label,
  hint,
  error,
  ref,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: string;
  hint?: string;
  error?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  const [shown, setShown] = useState(false);
  const ids = useFieldIds({ hasHint: Boolean(hint), hasError: Boolean(error) });
  return (
    <Field {...ids} label={label} hint={hint} error={error}>
      <div className="relative">
        <input
          {...rest}
          ref={ref}
          id={ids.fieldId}
          type={shown ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={ids.describedBy}
          className="input pr-10"
        />
        <button
          type="button"
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
          className="absolute inset-y-0 right-0 grid w-10 place-items-center text-ink-muted hover:text-ink [&>svg]:size-4!"
        >
          {shown ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
    </Field>
  );
}
