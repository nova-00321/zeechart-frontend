import { useState, type FormEvent } from 'react';
import type { ProjectEvent } from '../../api/types';
import { toIsoDate } from '../../components/ui/calendar';
import { ColorPalette } from '../../components/ui/ColorPalette';
import { DatePicker } from '../../components/ui/DatePicker';
import { Input } from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import Popover from '../../components/ui/Popover';
import { useAppStore } from '../../store/app-store';
import { TASK_COLORS } from '../../theme/task-colors';
import { addDaysIso } from '../../components/ui/calendar';
import { parseDay } from '../tasks';

/** The color a new event starts with: red, like a warning. */
const DEFAULT_EVENT_COLOR = TASK_COLORS.find((color) => color.name === 'Red')?.value ?? '#e34948';
/** A new event made by clicking a day lasts a week, which the dates can then change. */
const NEW_EVENT_DAYS = 7;

interface EventModalProps {
  /** The event to edit; leave out to make a new one. */
  event?: ProjectEvent;
  /** For a new event: the day it starts on ("YYYY-MM-DD"). */
  start?: string;
  onClose: () => void;
}

// Makes or edits one event: its name, color and first and last day. The form is mounted only while
// the dialog is open (see `ChartBoard`), so it always starts from the event's saved values.
export default function EventModal({ event, start, onClose }: EventModalProps) {
  const first = event?.startDate.slice(0, 10) ?? start ?? toIsoDate(new Date());
  const last = event?.endDate.slice(0, 10) ?? addDaysIso(first, NEW_EVENT_DAYS - 1);
  const [name, setName] = useState(event?.name ?? '');
  const [color, setColor] = useState(event?.color ?? DEFAULT_EVENT_COLOR);
  const [from, setFrom] = useState<Date>(parseDay(first));
  const [to, setTo] = useState<Date>(parseDay(last));
  const [colorOpen, setColorOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const trimmed = name.trim();
  const canSave = trimmed.length > 0 && to >= from && !busy;

  const save = async (submitted: FormEvent) => {
    submitted.preventDefault();
    if (!canSave) return;
    const projectId = useAppStore.getState().selectedProjectId;
    if (!event && !projectId) return;
    setBusy(true);
    const dates = { startDate: toIsoDate(from), endDate: toIsoDate(to) };
    const { createEvent, updateEvent } = useAppStore.getState();
    const done = event
      ? await updateEvent(event.id, { name: trimmed, color, ...dates })
      : await createEvent({ name: trimmed, color, ...dates, projectId: projectId! });
    setBusy(false);
    if (done) onClose();
  };

  const remove = async () => {
    if (!event) return;
    setBusy(true);
    const done = await useAppStore.getState().deleteEvent(event.id);
    setBusy(false);
    if (done) onClose();
  };

  return (
    <Modal
      open
      // Don't let Esc or a click outside close it while a request is running.
      onOpenChange={(open) => !open && !busy && onClose()}
      size="md"
      title="Event"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          {event ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void remove()}
            >
              Delete Event
            </button>
          ) : (
            <span />
          )}
          <button type="submit" form="event-form" className="btn btn-primary" disabled={!canSave}>
            {busy ? 'Saving…' : event ? 'Save Changes' : 'Create Event'}
          </button>
        </div>
      }
    >
      <form id="event-form" className="flex flex-col gap-3" onSubmit={(e) => void save(e)}>
        <div className="flex items-end gap-3">
          <Input
            label="Event name"
            size="sm"
            fieldClassName="flex-1"
            value={name}
            maxLength={255}
            autoComplete="off"
            autoFocus
            required
            onChange={(changed) => setName(changed.target.value)}
          />
          <div className="field">
            <span className="field-label">Color</span>
            <Popover
              open={colorOpen}
              onOpenChange={setColorOpen}
              trigger={
                <button
                  type="button"
                  aria-label="Change color"
                  className="grid size-9 place-items-center rounded-full border border-line"
                >
                  <span
                    aria-hidden
                    className="size-7 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.15)]"
                    style={{ backgroundColor: color }}
                  />
                </button>
              }
            >
              <ColorPalette
                aria-label="Color"
                inline
                colors={TASK_COLORS}
                value={color}
                onValueChange={(picked) => {
                  setColor(picked);
                  setColorOpen(false);
                }}
              />
            </Popover>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <DatePicker
            label="Start date"
            className="input-sm"
            value={from}
            onChange={(date) => {
              if (!date) return;
              setFrom(date);
              // The end can't be before the start: move it along.
              if (to < date) setTo(date);
            }}
          />
          <DatePicker
            label="End date"
            className="input-sm"
            value={to}
            minDate={from}
            onChange={(date) => date && setTo(date)}
          />
        </div>
      </form>
    </Modal>
  );
}
