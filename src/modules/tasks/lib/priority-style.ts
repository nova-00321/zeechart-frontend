// The letter says the priority; the tint only adds to it.
const PRIORITY_BADGE: Record<string, string> = {
  low: 'border-line-strong bg-field text-ink-muted',
  medium: 'border-warning-line bg-warning-soft text-warning',
  high: 'border-danger-line bg-danger-soft text-danger',
};

export const priorityClass = (priority: string) => PRIORITY_BADGE[priority] ?? PRIORITY_BADGE.low;
