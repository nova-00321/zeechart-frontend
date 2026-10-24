# Plan: Input, Toggle, DatePicker, DateRangePicker (frontend, branch `feat/34-UI-primitive-input-datePicker-toggle`)

## Context

Round 2 of the UI primitives (round 1, buttons/badges/dropdown, merged as PR #36). The
user asked for **Input, Toggle, DatePicker and DateRangePicker**, each drafted file shown
in full. The user
already started `src/shared/ui/components/DatePicker.tsx` (a plain button + empty popup with
"Calendar goes here") and dropped `<DatePicker/>` at the bottom of `/style-guide`.
This plan completes that draft and adds the other two, built only on the design tokens,
accessible, and documented on `/style-guide` like round 1.

Rules carried over: work on the current branch `feat/34-UI-primitive-input-datePicker-toggle`
(based on develop after PR #36); **never commit or push**.

**Step 0 (first action after approval):** save this whole plan, unchanged, as
`frontend/docs/ui-primitives-input-toggle-datepicker.md` (new `docs/` folder, same
convention as `backend/docs/`), so the team can review the drafted code in the repo.
Then implement the files below.

## Decisions

- **Exports**: named exports (`export function Input`), following the user's DatePicker
  draft. (Round 1's `Dropdown` uses a default export; left as is.) **Changed in #74:** a file
  with one component now has a default export (`export default function Input`,
  `import Input from '…/Input'`), as in `features/`; the code below shows the original.
- **Behavior from libraries**: Radix `Switch` (Toggle) and Radix `Popover` (DatePicker
  popup) from the already-installed `radix-ui`; **`react-day-picker` 10.0.2** for the
  calendar (new dependency; brings `date-fns` along; React 19 OK). Its own CSS is not
  imported: every calendar part is styled through its `classNames` prop with our tokens.
- **Shared field layout**: label + control + hint + error appear in Input and DatePicker,
  so they share a small `Field` component and a `useFieldIds` hook that wires `htmlFor`,
  `aria-describedby` and `aria-invalid` (hook in its own file so Vite fast refresh stays
  happy).
- **CSS classes** (Bootstrap-style, like round 1) in `src/styles/forms.css`: `input`,
  `input-sm`, `input-lg`, `field`, `field-hint`, `field-error`, `switch`, `switch-thumb`.
  The `input` class also works on plain `<input>`, `<select>`, `<textarea>` without React.
- `input` doesn't set `display` (so `flex` on the DatePicker trigger can't conflict).
- **DateRangePicker**: two months side by side (stacked on narrow screens), pill trigger
  "start → end" like the reference's `.prop-daterange`. It handles clicks itself rather
  than react-day-picker's extend/shrink logic: **1st click = start, 2nd click = end**
  (either direction), then the popup closes and `onChange` fires with a complete range.
  Esc / outside click mid-way keeps the previous value. Footer text says
  "Pick a start date" / "Pick an end date".
- Calendar styles, date formatting and the calendar icon are shared by both pickers:
  `src/shared/ui/lib/calendar.ts` and `CalendarIcon.tsx`.
- Switch colors use existing tokens only, checked for ≥ 3:1 (non-text) in both modes:
  off = `field` track + `line-strong` border + `ink-muted` thumb (4.3 / 5.2),
  on = `accent` track + `on-accent` thumb (3.77 / 8.23).

## Files

| File                                            | Status             | Role                                                                |
| ----------------------------------------------- | ------------------ | ------------------------------------------------------------------- |
| `src/styles/forms.css`                          | new                | `input*`, `field*`, `switch*` classes                               |
| `src/styles/overlays.css`                       | edit               | add `surface-popover` (date picker popup)                           |
| `src/index.css`                                 | edit               | import `forms.css`                                                  |
| `src/shared/ui/hooks/use-field-ids.ts`          | new                | ids for label / hint / error wiring                                 |
| `src/shared/ui/components/Field.tsx`            | new                | label + control + hint + error layout                               |
| `src/shared/ui/components/Input.tsx`            | new                | `<Input>`                                                           |
| `src/shared/ui/components/Toggle.tsx`           | new                | `<Toggle>` (Radix Switch)                                           |
| `src/shared/ui/lib/calendar.ts`                 | new                | shared calendar classes, date format, min/max → disabled days       |
| `src/shared/ui/components/CalendarIcon.tsx`     | new                | shared trigger icon                                                 |
| `src/shared/ui/components/DatePicker.tsx`       | replace user draft | `<DatePicker>` (Radix Popover + DayPicker)                          |
| `src/shared/ui/components/DateRangePicker.tsx`  | new                | `<DateRangePicker>` (two months, start → end)                       |
| `src/pages/StyleGuide/InputsSection.tsx`        | new                | showcase                                                            |
| `src/pages/StyleGuide/TogglesSection.tsx`       | new                | showcase                                                            |
| `src/pages/StyleGuide/DatePickerSection.tsx`    | new                | showcase (single + range)                                           |
| `src/pages/StyleGuide/index.tsx`                | edit               | nav + sections; remove stray `<DatePicker/>` and old input specimen |
| `package.json` / lock                           | edit               | `npm install react-day-picker`                                      |
| `docs/ui-primitives-input-toggle-datepicker.md` | new                | this plan, for review                                               |

---

## Drafted code

### `src/styles/forms.css` (new)

```css
/*
 * Form controls: text inputs, selects, textareas, switches.
 *
 *   <input class="input" />                  default
 *   <input class="input input-sm" />         small
 *   <input class="input" aria-invalid="true" /> error state
 *   <div class="field"><label class="field-label">…</label> <input class="input"> <p class="field-hint">…</p></div>
 *
 * React wrappers: src/shared/ui/components/Input.tsx, Toggle.tsx, DatePicker.tsx.
 */

@utility input {
  width: 100%;
  height: var(--input-h, --theme(--spacing-control));
  padding-inline: var(--input-px, 0.625rem);
  border: 1px solid --theme(--color-line-strong);
  background-color: --theme(--color-field);
  color: --theme(--color-ink);
  font-size: var(--input-font-size, --theme(--text-body));
  line-height: --theme(--text-body--line-height);
  outline: none;
  border-radius: var(--input-radius-override, var(--input-radius, 0.5rem));
  transition:
    border-color 150ms,
    box-shadow 150ms;

  &::placeholder {
    color: --theme(--color-ink-muted);
    opacity: 1;
  }

  &:hover:where(:not(:disabled, :focus, [aria-invalid='true'])) {
    border-color: --theme(--color-ink-faint);
  }

  &:focus {
    border-color: --theme(--color-focus);
    box-shadow: 0 0 0 3px --theme(--color-accent-soft);
  }

  &[aria-invalid='true'] {
    border-color: --theme(--color-danger-line);
  }

  &[aria-invalid='true']:focus {
    box-shadow: 0 0 0 3px --theme(--color-danger-soft);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  /* <textarea class="input">: grows with content rows, resizable vertically. */
  &:is(textarea) {
    height: auto;
    min-height: 5rem;
    padding-block: 0.5rem;
    resize: vertical;
  }
}

@utility input-sm {
  --input-h: --theme(--spacing-control-sm);
  --input-px: 0.5rem;
  --input-radius: 0.375rem;
  --input-font-size: --theme(--text-caption);
}

@utility input-lg {
  --input-h: --theme(--spacing-control-lg);
  --input-px: 0.75rem;
}

/* Fully rounded (e.g. the date-range pill). Override variable, so it works
   together with input-sm / input-lg in any order. */
@utility input-pill {
  --input-radius-override: 9999px;
  --input-px: 0.875rem;
}

/* ---- Field layout (label + control + hint/error) ------------------------- */

@utility field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

@utility field-hint {
  font-size: --theme(--text-caption);
  line-height: --theme(--text-caption--line-height);
  color: --theme(--color-ink-muted);
}

/* Error message: icon + text, never color alone. */
@utility field-error {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: --theme(--text-caption);
  line-height: --theme(--text-caption--line-height);
  color: --theme(--color-danger);

  & svg {
    width: 1em;
    height: 1em;
    flex-shrink: 0;
  }
}

/* ---- Switch (Radix Switch: button[role=switch] + thumb) ------------------ */

@utility switch {
  position: relative;
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  width: 2rem;
  height: 1.125rem;
  padding: 1px;
  border: 1px solid --theme(--color-line-strong);
  border-radius: 9999px;
  background-color: --theme(--color-field);
  cursor: pointer;
  transition:
    background-color 150ms,
    border-color 150ms;

  &[data-state='checked'] {
    border-color: --theme(--color-accent);
    background-color: --theme(--color-accent);
  }

  &:focus-visible {
    outline: 2px solid --theme(--color-focus);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

@utility switch-thumb {
  display: block;
  /* track height - 2px border - 2px padding */
  width: calc(1.125rem - 4px);
  height: calc(1.125rem - 4px);
  border-radius: 9999px;
  background-color: --theme(--color-ink-muted);
  transition:
    transform 150ms,
    background-color 150ms;

  &[data-state='checked'] {
    /* track width - track height */
    transform: translateX(0.875rem);
    background-color: --theme(--color-on-accent);
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}
```

### `src/styles/overlays.css` (edit: append)

```css
/* Popup panel for pickers (date now; color later). z-index 3000 = the
   reference's band for date/color pickers. */
@utility surface-popover {
  z-index: 3000;
  padding: 0.75rem;
  border: 1px solid --theme(--color-line);
  border-radius: 1rem;
  background-color: --theme(--color-elevated);
  box-shadow: --theme(--shadow-popover);
  color: --theme(--color-ink-body);

  &[data-state='open'] {
    animation: zc-fade-in 120ms ease-out;
  }
}
```

### `src/index.css` (edit)

```css
@import 'tailwindcss';
@import './styles/theme.css';
@import './styles/buttons.css';
@import './styles/badges.css';
@import './styles/forms.css';
@import './styles/overlays.css';
```

### `src/shared/ui/hooks/use-field-ids.ts` (new)

```ts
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
```

### `src/shared/ui/components/Field.tsx` (new)

```tsx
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
export function Field({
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
```

### `src/shared/ui/components/Input.tsx` (new)

```tsx
import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import { Field } from './Field';
import { useFieldIds } from './use-field-ids';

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

export function Input({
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
```

### `src/shared/ui/components/Toggle.tsx` (new)

```tsx
import { Switch } from 'radix-ui';
import { useId, type ReactNode } from 'react';

/*
 * On/off switch (Radix Switch: role="switch", Space/Enter toggle, aria-checked).
 *
 *   <Toggle label="Show weekends" checked={on} onCheckedChange={setOn} />
 *   <Toggle aria-label="Lock chart" checked={locked} onCheckedChange={setLocked} />
 *
 * Use a visible `label` when possible; otherwise `aria-label` is required.
 * Toggles apply immediately; for choices confirmed with a Save button, use a checkbox.
 */

interface ToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  /** Muted helper text under the label. */
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

export function Toggle({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  id,
  className = '',
  'aria-label': ariaLabel,
}: ToggleProps) {
  const generated = useId();
  const switchId = id ?? generated;
  const descriptionId = description ? `${switchId}-description` : undefined;

  const control = (
    <Switch.Root
      id={switchId}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={label ? undefined : ariaLabel}
      aria-describedby={descriptionId}
      className={label ? 'switch mt-0.5' : `switch ${className}`}
    >
      <Switch.Thumb className="switch-thumb" />
    </Switch.Root>
  );

  if (!label) return control;

  return (
    <div className={`flex items-start gap-2.5 ${className}`}>
      {control}
      <div className="flex flex-col gap-0.5">
        <label
          htmlFor={switchId}
          className={`text-body text-ink ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
        >
          {label}
        </label>
        {description && (
          <p id={descriptionId} className="field-hint">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
```

### `src/shared/ui/lib/calendar.ts` (new, shared by both pickers)

```ts
import type { ClassNames, Matcher } from 'react-day-picker';

// Shared calendar setup for DatePicker and DateRangePicker.
// react-day-picker's own CSS isn't loaded: every part is styled here with tokens.

export const formatDate = (date: Date) =>
  new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' }).format(
    date,
  );

/** minDate / maxDate → react-day-picker "disabled" matchers. */
export function limitsToMatchers(minDate?: Date, maxDate?: Date): Matcher[] {
  const matchers: Matcher[] = [];
  if (minDate) matchers.push({ before: minDate });
  if (maxDate) matchers.push({ after: maxDate });
  return matchers;
}

// `!` (important) on selected states so they win over the hover/today styles.
export const CALENDAR_CLASSES: Partial<ClassNames> = {
  root: 'relative text-body',
  months: 'flex flex-col gap-4',
  month: 'flex flex-col gap-2',
  month_caption: 'flex h-control-sm items-center justify-center px-9',
  caption_label: 'text-control font-semibold text-ink',
  nav: 'absolute inset-x-0 top-0 flex items-center justify-between',
  button_previous: 'btn btn-ghost btn-icon btn-sm',
  button_next: 'btn btn-ghost btn-icon btn-sm',
  chevron: 'size-4 fill-current',
  month_grid: 'border-collapse',
  weekday: 'size-9 text-center text-micro text-ink-muted',
  day: 'p-0 text-center',
  day_button:
    'flex size-9 cursor-pointer items-center justify-center rounded-lg text-small text-ink-body transition-colors duration-100 hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus',
  today: '[&>button]:font-bold [&>button]:text-accent-strong',
  selected: '[&>button]:bg-accent! [&>button]:text-on-accent! [&>button]:hover:bg-accent-strong!',
  outside: '[&>button]:text-ink-muted [&>button]:opacity-60',
  disabled: '[&>button]:cursor-not-allowed [&>button]:opacity-40 [&>button]:hover:bg-transparent',
  hidden: 'invisible',
  footer: 'pt-2 text-center text-caption text-ink-muted',
};

// Range: start/end are solid accent; the days between get a continuous soft band
// (on the cells, so it has no gaps); `selected` is cleared so range_* decide.
const RANGE_END =
  'bg-accent-soft [&>button]:bg-accent! [&>button]:text-on-accent! [&>button]:hover:bg-accent-strong!';

export const RANGE_CALENDAR_CLASSES: Partial<ClassNames> = {
  ...CALENDAR_CLASSES,
  months: 'flex flex-col gap-4 sm:flex-row sm:gap-6',
  selected: '',
  range_start: `rounded-l-lg ${RANGE_END}`,
  range_end: `rounded-r-lg ${RANGE_END}`,
  range_middle: 'bg-accent-soft [&>button]:rounded-none [&>button]:text-accent-strong',
};
```

### `src/shared/ui/components/CalendarIcon.tsx` (new)

```tsx
/** Calendar glyph for date-picker triggers (decorative). */
export function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      className="size-4 shrink-0 text-ink-muted"
      aria-hidden
    >
      <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" />
      <path d="M2.5 6.5h11M5.5 2v3M10.5 2v3" strokeLinecap="round" />
    </svg>
  );
}
```

### `src/shared/ui/components/DatePicker.tsx` (replaces the user's draft)

Keeps the draft's idea (trigger button + popup) and fills in the calendar.

```tsx
import { Popover } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { DayPicker } from 'react-day-picker';
import { CALENDAR_CLASSES, formatDate, limitsToMatchers } from './calendar';
import { CalendarIcon } from './CalendarIcon';
import { Field } from './Field';
import { useFieldIds } from './use-field-ids';

/*
 * Single-date picker: an input-styled button that opens a calendar popup.
 * Radix Popover handles open/close, Esc, outside click and returning focus;
 * react-day-picker handles the calendar grid and its keyboard navigation
 * (arrows = day/week, PageUp/PageDown = month, Home/End = week start/end).
 *
 *   <DatePicker label="Due date" value={due} onChange={setDue} />
 *   <DatePicker value={start} onChange={setStart} minDate={today} />
 */

interface DatePickerProps {
  value: Date | undefined;
  /** Called with the picked date, or undefined when the selected day is clicked again. */
  onChange: (date: Date | undefined) => void;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  placeholder?: string;
  disabled?: boolean;
  /** Earliest / latest selectable day. */
  minDate?: Date;
  maxDate?: Date;
  id?: string;
  /** Class for the trigger button. */
  className?: string;
  /** Class for the wrapper (label + trigger + messages). */
  fieldClassName?: string;
}

export function DatePicker({
  value,
  onChange,
  label,
  hint,
  error,
  placeholder = 'Select a date',
  disabled,
  minDate,
  maxDate,
  id,
  className = '',
  fieldClassName,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const ids = useFieldIds({ id, hasHint: Boolean(hint), hasError: Boolean(error) });

  return (
    <Field {...ids} label={label} hint={hint} error={error} className={fieldClassName}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            type="button"
            id={ids.fieldId}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={ids.describedBy}
            aria-haspopup="dialog"
            className={`flex input cursor-pointer items-center gap-2 text-left ${className}`}
          >
            <CalendarIcon />
            <span className={`flex-1 truncate ${value ? '' : 'text-ink-muted'}`}>
              {value ? formatDate(value) : placeholder}
            </span>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
            collisionPadding={8}
            // Let the calendar focus the selected day (or today) instead of the panel.
            onOpenAutoFocus={(event) => event.preventDefault()}
            className="surface-popover"
          >
            <DayPicker
              mode="single"
              selected={value}
              onSelect={(date) => {
                onChange(date);
                setOpen(false);
              }}
              defaultMonth={value ?? minDate}
              disabled={limitsToMatchers(minDate, maxDate)}
              autoFocus
              showOutsideDays
              classNames={CALENDAR_CLASSES}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}
```

### `src/shared/ui/components/DateRangePicker.tsx` (new)

```tsx
import { Popover } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { DayPicker, type DateRange } from 'react-day-picker';
import { formatDate, limitsToMatchers, RANGE_CALENDAR_CLASSES } from './calendar';
import { CalendarIcon } from './CalendarIcon';
import { Field } from './Field';
import { useFieldIds } from './use-field-ids';

/*
 * Date range picker: a pill trigger showing "start → end" that opens a
 * two-month calendar. 1st click = start, 2nd click = end (either direction,
 * the same day twice = a one-day range); then it closes and calls onChange.
 * Esc or clicking outside mid-way keeps the previous value.
 *
 *   <DateRangePicker label="Task dates" value={range} onChange={setRange} />
 */

export type { DateRange };

interface DateRangePickerProps {
  value: DateRange | undefined;
  /** Called only with a complete range (both from and to set). */
  onChange: (range: DateRange) => void;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  startPlaceholder?: string;
  endPlaceholder?: string;
  disabled?: boolean;
  minDate?: Date;
  maxDate?: Date;
  /** Months shown side by side (stacked on narrow screens). */
  numberOfMonths?: number;
  id?: string;
  className?: string;
  fieldClassName?: string;
}

export function DateRangePicker({
  value,
  onChange,
  label,
  hint,
  error,
  startPlaceholder = 'Start date',
  endPlaceholder = 'End date',
  disabled,
  minDate,
  maxDate,
  numberOfMonths = 2,
  id,
  className = '',
  fieldClassName,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  // Selection in progress inside the popup; committed to onChange only when complete.
  const [draft, setDraft] = useState<DateRange | undefined>(value);
  const ids = useFieldIds({ id, hasHint: Boolean(hint), hasError: Boolean(error) });

  const handleOpenChange = (next: boolean) => {
    if (next) setDraft(value); // start from the current value each time
    setOpen(next);
  };

  const handleDayClick = (day: Date) => {
    // No start yet, or a complete range shown: this click starts a new range.
    if (!draft?.from || draft.to) {
      setDraft({ from: day, to: undefined });
      return;
    }
    const range: DateRange =
      day < draft.from ? { from: day, to: draft.from } : { from: draft.from, to: day };
    setDraft(range);
    onChange(range);
    setOpen(false);
  };

  const pickingEnd = Boolean(draft?.from && !draft.to);

  return (
    <Field {...ids} label={label} hint={hint} error={error} className={fieldClassName}>
      <Popover.Root open={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger asChild>
          <button
            type="button"
            id={ids.fieldId}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={ids.describedBy}
            aria-haspopup="dialog"
            className={`flex input cursor-pointer items-center gap-2 text-left input-pill ${className}`}
          >
            <CalendarIcon />
            <span className="flex flex-1 items-center gap-1.5 truncate">
              <span className={value?.from ? '' : 'text-ink-muted'}>
                {value?.from ? formatDate(value.from) : startPlaceholder}
              </span>
              <span aria-hidden className="text-ink-muted">
                →
              </span>
              <span className="sr-only">to</span>
              <span className={value?.to ? '' : 'text-ink-muted'}>
                {value?.to ? formatDate(value.to) : endPlaceholder}
              </span>
            </span>
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={4}
            collisionPadding={8}
            onOpenAutoFocus={(event) => event.preventDefault()}
            className="surface-popover"
          >
            <DayPicker
              mode="range"
              selected={draft}
              // Our own two-click logic instead of react-day-picker's extend/shrink.
              onSelect={(_range, day) => handleDayClick(day)}
              numberOfMonths={numberOfMonths}
              defaultMonth={value?.from ?? minDate}
              disabled={limitsToMatchers(minDate, maxDate)}
              autoFocus
              showOutsideDays={false}
              classNames={RANGE_CALENDAR_CLASSES}
              footer={pickingEnd ? 'Pick an end date' : 'Pick a start date'}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}
```

### `src/pages/StyleGuide/InputsSection.tsx` (new)

```tsx
import { useState } from 'react';
import { Input } from '../../components/ui/Input';
import { Example, Section, Specimen } from './Specimen';

export default function InputsSection() {
  const [project, setProject] = useState('Ro');
  const tooShort = project.length > 0 && project.length < 3;

  return (
    <Section
      id="inputs"
      title="Input"
      description={
        <>
          React component <code className="font-mono">src/shared/ui/components/Input.tsx</code>:
          label, hint and error are connected for screen readers automatically. It's built on the{' '}
          <code className="font-mono">input</code> class (
          <code className="font-mono">src/styles/forms.css</code>), which also works on plain{' '}
          <code className="font-mono">&lt;input&gt;</code>,{' '}
          <code className="font-mono">&lt;select&gt;</code> and{' '}
          <code className="font-mono">&lt;textarea&gt;</code>.
        </>
      }
    >
      <Specimen
        title="Label and hint"
        component="<Input label hint>"
        classes={['field', 'field-label', 'input', 'field-hint']}
        code={
          '<Input label="Task name" hint="Shown on the chart bar." placeholder="e.g. Design review" />'
        }
      >
        <Input
          label="Task name"
          hint="Shown on the chart bar."
          placeholder="e.g. Design review"
          fieldClassName="w-full max-w-sm"
        />
      </Specimen>

      <Specimen
        title="Validation error"
        component="<Input error>"
        classes={['field-error']}
        note="Edit the value: under 3 characters shows the error. The input gets aria-invalid and the message is linked with aria-describedby."
        code={`<Input
  label="Project name"
  value={name}
  onChange={(e) => setName(e.target.value)}
  error={name.length < 3 ? 'Use at least 3 characters.' : undefined}
/>`}
      >
        <Input
          label="Project name"
          value={project}
          onChange={(event) => setProject(event.target.value)}
          error={tooShort ? 'Use at least 3 characters.' : undefined}
          fieldClassName="w-full max-w-sm"
        />
      </Specimen>

      <Specimen
        title="Sizes"
        component="<Input size>"
        classes={['input-sm', 'input-lg']}
        code={'<Input size="sm" aria-label="Search tasks" placeholder="Search…" />'}
      >
        <Example classes="input input-sm">
          <div className="w-56">
            <Input size="sm" aria-label="Small example" placeholder="Small" />
          </div>
        </Example>
        <Example classes="input">
          <div className="w-56">
            <Input aria-label="Default example" placeholder="Default" />
          </div>
        </Example>
        <Example classes="input input-lg">
          <div className="w-56">
            <Input size="lg" aria-label="Large example" placeholder="Large" />
          </div>
        </Example>
      </Specimen>

      <Specimen
        title="Plain elements & states"
        component="<input> · <select> · <textarea>"
        classes={['input']}
        note="Class only, no React component needed. Disabled and read-only use the normal HTML attributes."
        code={'<select className="input">…</select>\n<textarea className="input" rows={3} />'}
      >
        <div className="grid w-full max-w-2xl gap-3 sm:grid-cols-2">
          <select className="input" aria-label="Priority">
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
          <input className="input" aria-label="Disabled example" placeholder="Disabled" disabled />
          <input
            className="input"
            aria-label="Read-only example"
            value="Read-only value"
            readOnly
          />
          <textarea className="input" aria-label="Notes" rows={3} placeholder="Notes…" />
        </div>
      </Specimen>
    </Section>
  );
}
```

### `src/pages/StyleGuide/TogglesSection.tsx` (new)

```tsx
import { useState } from 'react';
import { Toggle } from '../../components/ui/Toggle';
import { Section, Specimen } from './Specimen';

export default function TogglesSection() {
  const [weekends, setWeekends] = useState(true);
  const [snap, setSnap] = useState(false);
  const [locked, setLocked] = useState(false);

  return (
    <Section
      id="toggles"
      title="Toggle"
      description={
        <>
          React component <code className="font-mono">src/shared/ui/components/Toggle.tsx</code>{' '}
          (Radix Switch). Space or Enter toggles it, and screen readers announce on/off. Use it for
          settings that apply immediately.
        </>
      }
    >
      <Specimen
        title="With label and description"
        component="<Toggle label description>"
        classes={['switch', 'switch-thumb']}
        note={`Weekends: ${weekends ? 'on' : 'off'} · Snap: ${snap ? 'on' : 'off'}`}
        code={`<Toggle
  label="Show weekends"
  description="Shade Saturdays and Sundays on the timeline."
  checked={showWeekends}
  onCheckedChange={setShowWeekends}
/>`}
      >
        <div className="flex flex-col gap-4">
          <Toggle
            label="Show weekends"
            description="Shade Saturdays and Sundays on the timeline."
            checked={weekends}
            onCheckedChange={setWeekends}
          />
          <Toggle label="Snap to days" checked={snap} onCheckedChange={setSnap} />
        </div>
      </Specimen>

      <Specimen
        title="Without visible label · disabled"
        component="<Toggle aria-label> · <Toggle disabled>"
        note="No visible label? Pass aria-label, or screen readers just hear 'switch'."
        code={'<Toggle aria-label="Lock chart" checked={locked} onCheckedChange={setLocked} />'}
      >
        <Toggle aria-label="Lock chart" checked={locked} onCheckedChange={setLocked} />
        <Toggle label="Disabled (off)" checked={false} onCheckedChange={() => {}} disabled />
        <Toggle label="Disabled (on)" checked onCheckedChange={() => {}} disabled />
      </Specimen>
    </Section>
  );
}
```

### `src/pages/StyleGuide/DatePickerSection.tsx` (new)

```tsx
import { useState } from 'react';
import { DatePicker } from '../../components/ui/DatePicker';
import { DateRangePicker, type DateRange } from '../../components/ui/DateRangePicker';
import { Section, Specimen } from './Specimen';

const startOfToday = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export default function DatePickerSection() {
  // Lazy initializers: computed once, not on every render.
  const [today] = useState(startOfToday);
  const [due, setDue] = useState<Date | undefined>(undefined);
  const [start, setStart] = useState<Date | undefined>(() => addDays(startOfToday(), 3));
  const [taskRange, setTaskRange] = useState<DateRange | undefined>(() => ({
    from: startOfToday(),
    to: addDays(startOfToday(), 6),
  }));
  const [sprint, setSprint] = useState<DateRange | undefined>(undefined);

  return (
    <Section
      id="datepicker"
      title="Date picker & date range picker"
      description={
        <>
          React components{' '}
          <code className="font-mono">src/shared/ui/components/DatePicker.tsx</code> and{' '}
          <code className="font-mono">DateRangePicker.tsx</code> (Radix Popover + react-day-picker,
          shared styles in <code className="font-mono">calendar.ts</code>). Triggers use the{' '}
          <code className="font-mono">input</code> class, popups use{' '}
          <code className="font-mono">surface-popover</code>. Keyboard: Enter opens; arrows move by
          day/week, PageUp/PageDown by month; Enter picks; Esc closes and returns focus.
        </>
      }
    >
      <Specimen
        title="Basic"
        component="<DatePicker>"
        classes={['input', 'surface-popover']}
        note={`Value: ${due ? due.toDateString() : 'none'} (click the selected day again to clear)`}
        code={'<DatePicker label="Due date" value={due} onChange={setDue} />'}
      >
        <DatePicker label="Due date" value={due} onChange={setDue} fieldClassName="w-64" />
      </Specimen>

      <Specimen
        title="Limits, hint, error & disabled"
        component="<DatePicker minDate maxDate hint error disabled>"
        note="Only today through the next 30 days can be picked."
        code={`<DatePicker
  label="Start date"
  value={start}
  onChange={setStart}
  minDate={today}
  maxDate={addDays(today, 30)}
  hint="Within the next 30 days."
/>`}
      >
        <DatePicker
          label="Start date"
          value={start}
          onChange={setStart}
          minDate={today}
          maxDate={addDays(today, 30)}
          hint="Within the next 30 days."
          fieldClassName="w-64"
        />
        <DatePicker
          label="End date"
          value={undefined}
          onChange={() => {}}
          error="Pick an end date."
          fieldClassName="w-64"
        />
        <DatePicker
          label="Locked"
          value={today}
          onChange={() => {}}
          disabled
          fieldClassName="w-64"
        />
      </Specimen>

      <Specimen
        title="Date range"
        component="<DateRangePicker>"
        classes={['input', 'input-pill', 'surface-popover']}
        note={`Value: ${
          taskRange?.from && taskRange.to
            ? `${taskRange.from.toDateString()} → ${taskRange.to.toDateString()}`
            : 'none'
        }. Click a start day, then an end day; Esc halfway keeps the old range.`}
        code={'<DateRangePicker label="Task dates" value={range} onChange={setRange} />'}
      >
        <DateRangePicker
          label="Task dates"
          value={taskRange}
          onChange={setTaskRange}
          fieldClassName="w-80"
        />
      </Specimen>

      <Specimen
        title="Range with limits, empty & error"
        component="<DateRangePicker minDate maxDate error>"
        note="Sprint must be within the next 60 days."
        code={`<DateRangePicker
  label="Sprint"
  value={sprint}
  onChange={setSprint}
  minDate={today}
  maxDate={addDays(today, 60)}
  error={sprint ? undefined : 'Pick the sprint dates.'}
/>`}
      >
        <DateRangePicker
          label="Sprint"
          value={sprint}
          onChange={setSprint}
          minDate={today}
          maxDate={addDays(today, 60)}
          error={sprint ? undefined : 'Pick the sprint dates.'}
          fieldClassName="w-80"
        />
      </Specimen>
    </Section>
  );
}
```

### `src/pages/StyleGuide/index.tsx` (edit)

- Imports: remove `import { DatePicker } from '../../components/ui/DatePicker';`;
  add `InputsSection`, `TogglesSection`, `DatePickerSection`.
- `NAV`: insert after Dropdown: `{ id: 'inputs', label: 'Input' }`,
  `{ id: 'toggles', label: 'Toggle' }`, `{ id: 'datepicker', label: 'Date pickers' }`.
- Render `<InputsSection />`, `<TogglesSection />`, `<DatePickerSection />` after
  `<DropdownsSection />`.
- Remove the "Text input (current style)" specimen (replaced by the Input section) and
  the stray `<DatePicker/>` at the end of `<main>`.

---

## Things to confirm while implementing (not guessable from types alone)

- Tailwind's important suffix (`bg-accent!`) on the arbitrary `[&>button]:` variant, and
  that `selected` wins over `today`/hover in the built CSS.
- react-day-picker's built-in `Chevron` takes our `chevron` class (`fill-current`).
- `onOpenAutoFocus` + `autoFocus`: the selected day (or today) gets focus on open.
- Range mode: what react-day-picker marks while only `from` is set (`range_start` only,
  or also `range_end`); adjust the half-band look if it shows a one-sided soft band.
- `onSelect`'s second argument is the clicked day (signature `(selected, triggerDate, …)`).
- A width utility next to `input` (e.g. `w-56` directly on an `<input class="input">`)
  wins over the class's `width: 100%`; if not, document "set width on the wrapper".

## Verification

1. `npm install react-day-picker`; `npm run lint`, `npm run typecheck`, `npm run build`;
   Prettier check on the touched files only (don't format unrelated files);
   CI-equivalent run on a clean copy of the working tree.
2. Built CSS contains every new class (`input*` incl. `input-pill`, `field*`, `switch*`,
   `surface-popover`).
3. Headless Edge (DevTools protocol, scratchpad scripts as before), light and dark:
   - Input: label click focuses the input; focus ring; invalid example shows border +
     message and has `aria-invalid="true"` and `aria-describedby` → error id; disabled
     doesn't react to hover; select/textarea styled.
   - Toggle: click and Space toggle `aria-checked`; label click toggles; thumb moves;
     disabled can't toggle; aria-label present on the unlabeled one.
   - DatePicker: Enter opens, focus lands on a day, ArrowRight/ArrowDown move, Enter
     picks → popup closes, trigger shows the formatted date, focus back on trigger;
     Esc closes; min/max days are disabled; clicking the selected day clears.
   - DateRangePicker: two months show; 1st click sets start (footer "Pick an end date"),
     2nd click before the start swaps correctly; popup closes and the pill shows
     "start → end"; Esc after one click keeps the previous range; min/max days disabled;
     the middle band is continuous.
   - Screenshots of each section and both open calendars in both modes.
4. Contrast check (node script): input text/placeholder on `field`, switch thumb vs
   track (≥ 3:1), calendar day text, selected day, today, range-middle text on
   `accent-soft` in both modes.
5. `git status`: only the files above changed; nothing committed or pushed.

---

## Changes during implementation

Differences from the drafted code above, found while testing in the browser:

1. **DateRangePicker: start day wasn't highlighted while picking the end.** With only
   `from` set, react-day-picker marks the day as plain `selected`, which the range
   styles leave blank. Fix: the calendar is given `shownRange` (the pending start shown
   as a one-day range `{ from, to: from }`), so it gets the solid start/end style;
   the click logic still uses `draft`.
2. **Selected calendar days use `accent-strong`, not `accent`.** White on `accent` is
   3.77:1 (fails 4.5:1 for small text); white on `accent-strong` is 5.48:1 (dark mode
   10.37:1). Hover lightens to `accent`. Applies to single selection and range ends.
3. **Token page:** the three date pickers in "Limits, hint, error & disabled" are
   wrapped in a top-aligned row, because fields with a hint, an error or neither have
   different heights and the specimen row centers them.
4. `src/shared/ui/components/DatePicker.tsx` was created fresh: the user's draft file had
   already been removed from the working tree.
5. **Default range and no length limit (follow-up request).** New helpers in
   `src/shared/ui/lib/calendar.ts`: `startOfToday()`, `addMonths(date, n)` (clamps to the
   month's last day, e.g. Jan 31 → Feb 28) and `defaultDateRange()` = today → one month
   later. Use it as the initial state: `useState(defaultDateRange)`. The picker itself
   never limited the range length (two months are only the visible window; page with
   ‹ › between the two clicks); the token page now shows an unlimited "Sprint" example
   instead of the 60-day-limited one, and "Task dates" starts at the default range.
6. **DateRangePicker = two separate calendars (follow-up request).** Replaces the
   two-month range calendar and the two-click flow above. The popup now has a
   "Start date" calendar and an "End date" calendar, each a single-mode DayPicker with
   its own `month` / `onMonthChange`, so each is navigated independently (start and
   end can be months or years apart). Each pick calls `onChange` immediately (`to` may
   be `undefined` until an end is chosen); a footer shows the length ("149 days") and
   a Done button; Esc / outside click also close. End can't be before start: the end
   calendar disables days before `from`, the start calendar days after `to`. Both
   calendars paint the range with custom modifiers (`rangeModifiers()` +
   `RANGE_MODIFIER_CLASSES` in `calendar.ts`, replacing `RANGE_CALENDAR_CLASSES`).
   The `numberOfMonths` prop was removed. Calendars are labelled for screen readers
   (`aria-labelledby` → "Start date" / "End date").
