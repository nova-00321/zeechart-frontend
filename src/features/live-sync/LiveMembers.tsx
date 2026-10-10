import { memo } from 'react';
import { CLIENT_ID } from '../../api/client';
import Tooltip from '../../components/ui/Tooltip';
import { useAppStore } from '../../store/app-store';
import { TASK_COLORS } from '../../theme/task-colors';

// Who has the project open right now, beside the toolbar's Share switch (presence from the live
// connection, see features/live-sync/live-sync.ts). There is no sign-in yet, so a member is a browser tab's id:
// the first 8 characters show, the whole id is in the tooltip, and this tab is "You". Nothing shows
// while not sharing.

/** How many chips show; the rest are "+N". */
const SHOWN = 4;

/** The same color for the same id, every time, from the task palette. */
const colorOf = (id: string) => {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TASK_COLORS[hash % TASK_COLORS.length]?.value ?? '#2a78d6';
};

/** "3f2b8c1e" for a client id; "guest" for a tab that connected without one. */
const shortId = (id: string) => (id.startsWith('guest:') ? 'guest' : id.slice(0, 8));

function Chip({ id }: { id: string }) {
  const you = id === CLIENT_ID;
  return (
    <Tooltip content={you ? `You (this tab): ${id}` : id}>
      <span
        aria-label={you ? 'You' : `Member ${id}`}
        className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-caption tabular-nums ${
          you
            ? 'border-accent bg-accent-soft font-semibold text-accent-strong'
            : 'border-line bg-field text-ink'
        }`}
      >
        <span
          aria-hidden
          className="size-2 rounded-full"
          style={{ backgroundColor: colorOf(id) }}
        />
        {you ? 'You' : shortId(id)}
      </span>
    </Tooltip>
  );
}

function LiveMembers() {
  const sharing = useAppStore((state) => state.liveSharing);
  const members = useAppStore((state) => state.liveMembers);
  if (!sharing || members.length === 0) return null;
  // This tab first, then the others in the order they came.
  const ordered = [
    ...members.filter((id) => id === CLIENT_ID),
    ...members.filter((id) => id !== CLIENT_ID),
  ];
  const shown = ordered.slice(0, SHOWN);
  const more = ordered.slice(SHOWN);
  return (
    <div
      role="group"
      aria-label={`Here now: ${members.length}`}
      className="flex min-w-0 shrink-0 items-center gap-1.5"
    >
      <span className="text-caption text-ink-muted">Here</span>
      {shown.map((id) => (
        <Chip key={id} id={id} />
      ))}
      {more.length > 0 && (
        <Tooltip content={more.map(shortId).join(', ')}>
          <span className="inline-flex h-6 shrink-0 items-center rounded-full border border-line bg-field px-2 text-caption text-ink-muted tabular-nums">
            +{more.length}
          </span>
        </Tooltip>
      )}
    </div>
  );
}

export default memo(LiveMembers);
