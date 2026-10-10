// Inline icons shared by the showcase and the board. Every icon is 1.5 times the surrounding
// text size (so it follows the button or menu it sits in). The size is an inline style on
// purpose: buttons.css sets "svg { width: 1em }" for icons in buttons, and only an inline style
// beats that rule.
const base = {
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  style: { width: '1.5em', height: '1.5em', flexShrink: 0 },
};

export const CheckIcon = () => (
  <svg {...base}>
    <path d="M3.5 8.5l3 3 6-7" />
  </svg>
);

export const ArchiveIcon = () => (
  <svg {...base}>
    <path d="M2.5 3.5h11v3h-11zM3.5 6.5v6h9v-6M6.5 9h3" />
  </svg>
);

export const ReopenIcon = () => (
  <svg {...base}>
    <path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3" />
  </svg>
);

export const PlusIcon = () => (
  <svg {...base}>
    <path d="M8 3v10M3 8h10" />
  </svg>
);

export const TrashIcon = () => (
  <svg {...base}>
    <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5" />
  </svg>
);

export const MoreIcon = () => (
  <svg {...base} fill="currentColor" stroke="none">
    <circle cx="3.5" cy="8" r="1.25" />
    <circle cx="8" cy="8" r="1.25" />
    <circle cx="12.5" cy="8" r="1.25" />
  </svg>
);

export const CloseIcon = () => (
  <svg {...base}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);

export const ChevronDownIcon = () => (
  <svg {...base}>
    <path d="M4 6l4 4 4-4" />
  </svg>
);

export const DownloadIcon = () => (
  <svg {...base}>
    <path d="M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10" />
  </svg>
);

export const CopyIcon = () => (
  <svg {...base}>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 5.5V3.5a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2" />
  </svg>
);

export const MinusIcon = () => (
  <svg {...base}>
    <path d="M3 8h10" />
  </svg>
);

export const ZoomInIcon = () => (
  <svg {...base}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="M10.5 10.5L14 14M7 5v4M5 7h4" />
  </svg>
);

export const ArrowRightIcon = () => (
  <svg {...base}>
    <path d="M3 8h10M9.5 4.5L13 8l-3.5 3.5" />
  </svg>
);

export const LinkIcon = () => (
  <svg {...base}>
    <path d="M6.5 9.5l3-3M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1" />
  </svg>
);

/** Light theme. */
export const SunIcon = () => (
  <svg {...base}>
    <circle cx="8" cy="8" r="2.75" />
    <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05" />
  </svg>
);

/** Dark theme. */
export const MoonIcon = () => (
  <svg {...base}>
    <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" />
  </svg>
);

/** The system's theme (a screen). */
export const MonitorIcon = () => (
  <svg {...base}>
    <rect x="2" y="2.75" width="12" height="8.5" rx="1.25" />
    <path d="M6 14h4M8 11.25V14" />
  </svg>
);

/** Three linked nodes: sharing (the chart's live updates). */
export const ShareIcon = () => (
  <svg {...base}>
    <circle cx="11.5" cy="4" r="1.75" />
    <circle cx="4.5" cy="8" r="1.75" />
    <circle cx="11.5" cy="12" r="1.75" />
    <path d="M6 7.1l4-2.2M6 8.9l4 2.2" />
  </svg>
);

export const MagnetIcon = () => (
  <svg {...base}>
    <path d="M3 3v5a5 5 0 0 0 10 0V3H10v5a2 2 0 0 1-4 0V3zM3 5.5h3M10 5.5h3" />
  </svg>
);

export const TodayIcon = () => (
  <svg {...base}>
    <path d="M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10" />
  </svg>
);

export const ChevronRightIcon = () => (
  <svg {...base}>
    <path d="M6 3.5l4.5 4.5L6 12.5" />
  </svg>
);

export const LockIcon = () => (
  <svg {...base}>
    <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
  </svg>
);

export const RowsIcon = () => (
  <svg {...base}>
    <rect x="2.5" y="3" width="11" height="10" rx="1.5" />
    <path d="M2.5 6.5h11M2.5 9.5h11" />
  </svg>
);

export const PercentIcon = () => (
  <svg {...base}>
    <path d="M12 4L4 12" />
    <circle cx="5" cy="5" r="1.5" />
    <circle cx="11" cy="11" r="1.5" />
  </svg>
);

export const FlagIcon = () => (
  <svg {...base}>
    <path d="M4 14V2.5M4 3h8l-1.5 3L12 9H4" />
  </svg>
);

export const GroupIcon = () => (
  <svg {...base}>
    <path d="M2 4.5h4l1.5 1.5H14v6.5H2zM5 9.5h6" />
  </svg>
);

export const EditIcon = () => (
  <svg {...base}>
    <path d="M9.5 3.5H4a1 1 0 0 0-1 1V12a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1V6.5M7 9l.4-2.2L12.6 1.6l1.8 1.8-5.2 5.2z" />
  </svg>
);

export const UnlockIcon = () => (
  <svg {...base}>
    <path d="M4 7.5h8v6H4zM5.5 7.5V5a2.5 2.5 0 0 1 4.8-1" />
  </svg>
);

/** Filled arrow for folding: points right, turn it a quarter to point down. */
export const TriangleRightIcon = () => (
  <svg {...base} fill="currentColor" stroke="none">
    <path d="M5 3l7 5-7 5z" />
  </svg>
);

export const ExpandIcon = () => (
  <svg {...base}>
    <path d="M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9" />
  </svg>
);

/** Four corners pointing out: show something full screen. */
export const FullscreenIcon = () => (
  <svg {...base}>
    <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
  </svg>
);

/** Four corners pointing in: leave full screen. */
export const ExitFullscreenIcon = () => (
  <svg {...base}>
    <path d="M6 2.5V6H2.5M10 2.5V6h3.5M13.5 10H10v3.5M2.5 10H6v3.5" />
  </svg>
);

/** Show a password. */
export const EyeIcon = () => (
  <svg {...base}>
    <path d="M1.75 8S4 3.75 8 3.75 14.25 8 14.25 8 12 12.25 8 12.25 1.75 8 1.75 8z" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);

/** Hide a password. */
export const EyeOffIcon = () => (
  <svg {...base}>
    <path d="M6.6 3.9A6.4 6.4 0 0 1 8 3.75C12 3.75 14.25 8 14.25 8a11 11 0 0 1-1.6 2.2M10.1 10.6A2.9 2.9 0 0 1 5.4 6.6M4.1 5.1A10.7 10.7 0 0 0 1.75 8S4 12.25 8 12.25c1 0 1.9-.25 2.7-.65M2.5 2.5l11 11" />
  </svg>
);

/** A person (the signed-in user's menu). */
export const UserIcon = () => (
  <svg {...base}>
    <circle cx="8" cy="5.5" r="2.75" />
    <path d="M2.75 13.5c.7-2.4 2.8-3.75 5.25-3.75s4.55 1.35 5.25 3.75" />
  </svg>
);

/** A bell (notifications). */
export const BellIcon = () => (
  <svg {...base}>
    <path d="M4 11.5V7.25a4 4 0 0 1 8 0v4.25l1 1.25H3z" />
    <path d="M6.75 14.25a1.4 1.4 0 0 0 2.5 0" />
  </svg>
);

/** A person with a plus (invite someone). */
export const UserPlusIcon = () => (
  <svg {...base}>
    <circle cx="6.5" cy="5.5" r="2.5" />
    <path d="M1.75 13.5c.6-2.2 2.45-3.5 4.75-3.5s4.15 1.3 4.75 3.5" />
    <path d="M12.75 5v4M10.75 7h4" />
  </svg>
);

/** Two people (a project's members). */
export const UsersIcon = () => (
  <svg {...base}>
    <circle cx="6" cy="5.5" r="2.25" />
    <path d="M1.75 13c.55-2 2.15-3.25 4.25-3.25s3.7 1.25 4.25 3.25" />
    <path d="M10.5 3.6a2.2 2.2 0 0 1 0 3.8M12 9.9c1.1.45 1.9 1.6 2.25 3.1" />
  </svg>
);

/** A clock with a turning arrow (history). */
export const HistoryIcon = () => (
  <svg {...base}>
    <path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9" />
    <path d="M2.25 2.5v2.4h2.4" />
    <path d="M8 5v3.2l2 1.3" />
  </svg>
);

/** An arrow turning back (undo). */
export const UndoIcon = () => (
  <svg {...base}>
    <path d="M5.5 3.5L2.75 6.25 5.5 9" />
    <path d="M3 6.25h6.25a3.75 3.75 0 0 1 0 7.5H7" />
  </svg>
);

/** An arrow turning forward (redo). */
export const RedoIcon = () => (
  <svg {...base}>
    <path d="M10.5 3.5l2.75 2.75L10.5 9" />
    <path d="M13 6.25H6.75a3.75 3.75 0 0 0 0 7.5H9" />
  </svg>
);
