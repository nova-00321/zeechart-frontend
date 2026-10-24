import { useRef, useState, type FormEvent } from 'react';
import { versionOf, withBaseVersions } from '../../../shared/api/core/row-versions';
import type { ProjectEvent } from '../../../shared/api/types';
import { toIsoDate } from '../../../shared/utils/date';
import ColorPalette from '../../../shared/ui/components/ColorPalette';
import DatePicker from '../../../shared/ui/components/DatePicker';
import Input from '../../../shared/ui/components/Input';
import Modal from '../../../shared/ui/components/Modal';
import Popover from '../../../shared/ui/components/Popover';
import { useAppStore } from '../../../shared/store/app-store';
import { TASK_COLORS } from '../../../shared/theme/task-colors';
import { addDaysIso } from '../../../shared/utils/date';
import { parseDay } from '../../../shared/utils/date';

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
  // The event as the dialog opened on it: what the edit is compared with, and the version it is
  // based on (backend #21). A live update meanwhile is not an edit made here.
  const [opened] = useState(() =>
    event
      ? {
          name: event.name,
          color: event.color,
          first,
          last,
          version: versionOf(event.id) ?? event.version,
        }
      : null,
  );
  const [busy, setBusy] = useState(false);
  // Delete asks first: the button turns into "Yes, delete" and "Keep".
  const [confirming, setConfirming] = useState(false);
  // Keyboard focus follows the swap: to Keep when it asks, back to Delete Event on Keep.
  const deleteRef = useRef<HTMLButtonElement>(null);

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
    // An edit sends only what changed here, so it doesn't count as changing what someone else did.
    const changes = opened
      ? {
          ...(trimmed !== opened.name ? { name: trimmed } : {}),
          ...(color !== opened.color ? { color } : {}),
          ...(dates.startDate !== opened.first || dates.endDate !== opened.last ? dates : {}),
        }
      : {};
    const done = event
      ? Object.keys(changes).length === 0 ||
        (await withBaseVersions({ [event.id]: opened?.version }, () =>
          updateEvent(event.id, changes),
        ))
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
          {event && confirming ? (
            <div role="group" aria-label="Delete this event?" className="flex items-center gap-2">
              <span className="text-body text-ink-muted">Delete it?</span>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => void remove()}
              >
                Yes, delete
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                autoFocus
                onClick={() => {
                  setConfirming(false);
                  requestAnimationFrame(() => deleteRef.current?.focus());
                }}
              >
                Keep
              </button>
            </div>
          ) : event ? (
            <button
              ref={deleteRef}
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => setConfirming(true)}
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
