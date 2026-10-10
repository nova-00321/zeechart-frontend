import { useMemo } from 'react';

// A version as it was: its tasks (in their groups and order) and events on a small timeline. Read
// only, and drawn from the version's own contents: the live chart and the store are not touched,
// so nothing on the board changes while one looks at an old version.

export interface VersionTask {
  id: string;
  name: string;
  type: string;
  startDate: string;
  endDate: string;
  color: string;
  order: number;
  parentId: string | null;
  progress: number;
}
export interface VersionEvent {
  id: string;
  name: string;
  color: string;
  startDate: string;
  endDate: string;
}
export interface VersionContent {
  project: { name: string };
  tasks: VersionTask[];
  events: VersionEvent[];
  links: unknown[];
}

const DAY = 86_400_000;
const toDay = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const monthFormat = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** The tasks in the order of the list: each level by its order, groups followed by what they hold. */
function rowsOf(tasks: VersionTask[]): { task: VersionTask; depth: number }[] {
  const byParent = new Map<string | null, VersionTask[]>();
  const ids = new Set(tasks.map((task) => task.id));
  for (const task of tasks) {
    const parent = task.parentId && ids.has(task.parentId) ? task.parentId : null;
    byParent.set(parent, [...(byParent.get(parent) ?? []), task]);
  }
  const rows: { task: VersionTask; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const task of (byParent.get(parent) ?? []).sort((a, b) => a.order - b.order)) {
      rows.push({ task, depth });
      walk(task.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
}

export default function VersionPreview({ content }: { content: VersionContent }) {
  const rows = useMemo(() => rowsOf(content.tasks), [content.tasks]);
  const range = useMemo(() => {
    const days = [...content.tasks, ...content.events].flatMap((item) => [
      toDay(item.startDate),
      toDay(item.endDate),
    ]);
    if (days.length === 0) return null;
    const start = Math.min(...days) - DAY;
    const end = Math.max(...days) + 2 * DAY;
    return { start, span: end - start };
  }, [content]);

  if (!range) {
    return <p className="py-6 text-center text-body text-ink-muted">No tasks or events in it.</p>;
  }
  const at = (iso: string) => ((toDay(iso) - range.start) / range.span) * 100;
  const width = (start: string, end: string) =>
    Math.max(((toDay(end) - toDay(start) + DAY) / range.span) * 100, 0.6);
  // A tick at the first of each month in the range.
  const months: { left: number; label: string }[] = [];
  const first = new Date(range.start);
  for (
    let month = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1);
    month < range.start + range.span;
    month = Date.UTC(new Date(month).getUTCFullYear(), new Date(month).getUTCMonth() + 1, 1)
  ) {
    months.push({
      left: ((month - range.start) / range.span) * 100,
      label: monthFormat.format(month),
    });
  }

  return (
    <div className="overflow-hidden rounded-lg border border-line">
      <div className="grid grid-cols-[minmax(8rem,14rem)_1fr]">
        <div className="border-r border-b border-line bg-field px-2 py-1.5 text-caption font-semibold text-ink-muted">
          Task
        </div>
        <div className="relative h-7 border-b border-line bg-field">
          {/* Its first and last day, whatever the months. */}
          <span className="absolute top-1.5 left-1 text-caption text-ink-muted">
            {dayFormat.format(range.start + DAY)}
          </span>
          <span className="absolute top-1.5 right-1 text-caption text-ink-muted">
            {dayFormat.format(range.start + range.span - 2 * DAY)}
          </span>
          {months
            .filter((month) => month.left > 12 && month.left < 88)
            .map((month) => (
              <span
                key={month.left}
                className="absolute top-1.5 border-l border-line pl-1 text-caption text-ink-muted"
                style={{ left: `${month.left}%` }}
              >
                {month.label}
              </span>
            ))}
        </div>
      </div>
      <div className="max-h-[50vh] overflow-y-auto">
        {content.events.length > 0 && (
          <div className="grid grid-cols-[minmax(8rem,14rem)_1fr] border-b border-line">
            <div className="truncate border-r border-line px-2 py-1 text-caption font-semibold text-ink">
              Events
            </div>
            <div className="relative h-7">
              {content.events.map((event) => (
                <span
                  key={event.id}
                  title={`${event.name}: ${dayFormat.format(toDay(event.startDate))}–${dayFormat.format(toDay(event.endDate))}`}
                  className="absolute top-1 h-5 truncate rounded px-1 text-[0.625rem] leading-5 font-semibold text-white"
                  style={{
                    left: `${at(event.startDate)}%`,
                    width: `${width(event.startDate, event.endDate)}%`,
                    backgroundColor: event.color,
                  }}
                >
                  {event.name}
                </span>
              ))}
            </div>
          </div>
        )}
        {rows.map(({ task, depth }) => (
          <div
            key={task.id}
            data-preview-task={task.name}
            className="grid grid-cols-[minmax(8rem,14rem)_1fr] border-b border-line last:border-b-0"
          >
            <div
              className={`truncate border-r border-line py-1 pr-2 text-caption text-ink ${task.type === 'group' ? 'font-semibold' : ''}`}
              style={{ paddingLeft: `${0.5 + depth}rem` }}
            >
              {task.name}
            </div>
            <div className="relative h-7">
              {task.type === 'milestone' ? (
                <span
                  title={`${task.name}: ${dayFormat.format(toDay(task.startDate))}`}
                  className="absolute top-2 size-3 -translate-x-1/2 rotate-45"
                  style={{ left: `${at(task.startDate)}%`, backgroundColor: task.color }}
                />
              ) : (
                <span
                  title={`${task.name}: ${dayFormat.format(toDay(task.startDate))}–${dayFormat.format(toDay(task.endDate))}`}
                  className={`absolute rounded ${task.type === 'group' ? 'top-2.5 h-2' : 'top-1.5 h-4'}`}
                  style={{
                    left: `${at(task.startDate)}%`,
                    width: `${width(task.startDate, task.endDate)}%`,
                    backgroundColor: task.color,
                  }}
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
