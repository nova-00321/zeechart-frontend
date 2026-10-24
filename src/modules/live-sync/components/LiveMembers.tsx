import { memo } from 'react';
import { CLIENT_ID } from '../../../shared/api/core/client';
import Tooltip from '../../../shared/ui/components/Tooltip';
import { useAppStore } from '../../../shared/store/app-store';
import type { LiveMember } from '../live-sync-slice';
import { colorOf } from '../lib/member-color';
import { sharingOn } from '../lib/sharing';

// Who has the project open right now, beside the toolbar's Share switch (presence from the live
// connection, see live-sync/live-sync.ts): one chip per tab with the person's name, this
// tab as "You". Nothing shows while not sharing.

/** How many chips show; the rest are "+N". */
const SHOWN = 4;

/** This tab: the server names a tab by its user and its id (`<userId>:<CLIENT_ID>`). */
const isThisTab = (member: LiveMember) => member.id === `${member.userId}:${CLIENT_ID}`;

function Chip({ member }: { member: LiveMember }) {
  const you = isThisTab(member);
  return (
    <Tooltip content={you ? `You (this tab): ${member.name}` : member.name}>
      <span
        aria-label={you ? 'You' : member.name}
        className={`inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2 text-caption tabular-nums ${
          you
            ? 'border-accent bg-accent-soft font-semibold text-accent-strong'
            : 'border-line bg-field text-ink'
        }`}
      >
        <span
          aria-hidden
          className="size-2 rounded-full"
          style={{ backgroundColor: colorOf(member.userId) }}
        />
        <span className="max-w-28 truncate">{you ? 'You' : member.name}</span>
      </span>
    </Tooltip>
  );
}

function LiveMembers() {
  const sharing = useAppStore(sharingOn);
  const members = useAppStore((state) => state.liveMembers);
  if (!sharing || members.length === 0) return null;
  // This tab first, then the others in the order they came.
  const ordered = [...members.filter(isThisTab), ...members.filter((member) => !isThisTab(member))];
  const shown = ordered.slice(0, SHOWN);
  const more = ordered.slice(SHOWN);
  return (
    <div
      role="group"
      aria-label={`Here now: ${members.length}`}
      className="flex min-w-0 shrink-0 items-center gap-1.5"
    >
      <span className="text-caption text-ink-muted">Here</span>
      {shown.map((member) => (
        <Chip key={member.id} member={member} />
      ))}
      {more.length > 0 && (
        <Tooltip content={more.map((member) => member.name).join(', ')}>
          <span className="inline-flex h-6 shrink-0 items-center rounded-full border border-line bg-field px-2 text-caption text-ink-muted tabular-nums">
            +{more.length}
          </span>
        </Tooltip>
      )}
    </div>
  );
}

export default memo(LiveMembers);
