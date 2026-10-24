import { useState } from 'react';
import { startOfToday } from '../../shared/utils/date';
import { defaultDateRange } from '../../shared/ui/lib/calendar';
import DatePicker from '../../shared/ui/components/DatePicker';
import DateRangePicker, { type DateRange } from '../../shared/ui/components/DateRangePicker';
import { Section, Specimen } from './Specimen';

const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

const describeRange = (range: DateRange | undefined) =>
  range?.from || range?.to
    ? `${range.from?.toDateString() ?? '…'} → ${range.to?.toDateString() ?? '…'}`
    : 'none';

export default function DatePickerSection() {
  // Lazy initializers: computed once, not on every render.
  const [today] = useState(startOfToday);
  const [due, setDue] = useState<Date | undefined>(undefined);
  const [start, setStart] = useState<Date | undefined>(() => addDays(startOfToday(), 3));
  // Default range: today → one month later.
  const [taskRange, setTaskRange] = useState<DateRange | undefined>(defaultDateRange);
  const [sprint, setSprint] = useState<DateRange | undefined>(undefined);

  return (
    <Section
      id="datepicker"
      title="Date picker & date range picker"
      description={
        <>
          React components <code className="font-mono">src/shared/ui/DatePicker.tsx</code> and{' '}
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
        {/* Top-aligned: the fields have different heights (hint / error / none). */}
        <div className="flex flex-wrap items-start gap-3">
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
        </div>
      </Specimen>

      <Specimen
        title="Date range: default today → one month later"
        component="<DateRangePicker> + defaultDateRange()"
        classes={['input', 'input-pill', 'surface-popover']}
        note={`Value: ${describeRange(taskRange)}. Two separate calendars, each with its own ‹ › navigation: pick the start on the left and the end on the right, in any order and any distance apart. Each pick applies immediately; Done or Esc closes.`}
        code={`import { defaultDateRange } from '../components/ui/calendar';

const [range, setRange] = useState(defaultDateRange); // today → one month later
<DateRangePicker label="Task dates" value={range} onChange={setRange} />`}
      >
        <DateRangePicker
          label="Task dates"
          value={taskRange}
          onChange={setTaskRange}
          fieldClassName="w-80"
        />
      </Specimen>

      <Specimen
        title="Range: empty & error"
        component="<DateRangePicker error>"
        note={`Value: ${describeRange(sprint)}. Starts empty; any dates can be picked (minDate / maxDate are optional props, unset here). The error clears once both dates are set.`}
        code={`<DateRangePicker
  label="Sprint"
  value={sprint}
  onChange={setSprint}
  error={sprint?.from && sprint.to ? undefined : 'Pick the sprint dates.'}
/>`}
      >
        <DateRangePicker
          label="Sprint"
          value={sprint}
          onChange={setSprint}
          error={sprint?.from && sprint.to ? undefined : 'Pick the sprint dates.'}
          fieldClassName="w-80"
        />
      </Specimen>
    </Section>
  );
}
