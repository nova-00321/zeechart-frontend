import type { Dispatch, SetStateAction } from 'react';
import type { Task } from '../../../shared/api/types';
import { CloseIcon, MinusIcon, PlusIcon } from '../../../shared/icons/icons';
import Select from '../../../shared/ui/components/Select';
import { LINK_NAMES, LINK_TYPES, MAX_LAG, type LinkDraft } from '../lib/link-draft';
import { Labelled } from './FormBits';

/**
 * The "Dependencies" block of the edit dialog: the tasks this one follows, each with its link type
 * and lag, and a list to add another. The links are the dialog's drafts; nothing is saved here.
 */
export default function TaskLinksField({
  links,
  setLinks,
  tasksById,
  linkable,
  error,
}: {
  links: LinkDraft[];
  setLinks: Dispatch<SetStateAction<LinkDraft[]>>;
  tasksById: Map<string, Task>;
  /** The tasks that can still be added as one this one follows. */
  linkable: Task[];
  /** Why saving the links stopped, when it did. */
  error: string | null;
}) {
  const setLink = (index: number, change: Partial<LinkDraft>) =>
    setLinks((current) =>
      current.map((link, at) => (at === index ? { ...link, ...change } : link)),
    );

  return (
    <Labelled label="Dependencies">
      <div className="flex flex-col gap-1.5">
        {links.length === 0 && (
          <span className="text-caption text-ink-muted">It follows no other task.</span>
        )}
        {links.map((link, index) => {
          const from = tasksById.get(link.fromTaskId);
          return (
            <div
              key={link.id ?? `new-${link.fromTaskId}`}
              className="flex items-center gap-2 rounded-lg border border-line bg-field px-2.5 py-1.5"
            >
              <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">
                {from?.name ?? 'A deleted task'}
              </span>
              <div role="radiogroup" aria-label="Link type" className="flex gap-1">
                {LINK_TYPES.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    role="radio"
                    aria-checked={link.type === kind}
                    title={LINK_NAMES[kind]}
                    className={`rounded px-1.5 py-0.5 text-caption font-semibold ${
                      link.type === kind
                        ? 'bg-accent text-card'
                        : 'text-ink-muted hover:bg-hover hover:text-ink'
                    }`}
                    onClick={() => setLink(index, { type: kind })}
                  >
                    {kind}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label="One day less"
                className="btn btn-sm btn-ghost btn-icon"
                disabled={link.lagDays <= -MAX_LAG}
                onClick={() => setLink(index, { lagDays: link.lagDays - 1 })}
              >
                <MinusIcon />
              </button>
              <span
                className="w-10 text-center text-caption tabular-nums"
                aria-label={`Lag ${link.lagDays} days`}
              >
                {link.lagDays} d
              </span>
              <button
                type="button"
                aria-label="One day more"
                className="btn btn-sm btn-ghost btn-icon"
                disabled={link.lagDays >= MAX_LAG}
                onClick={() => setLink(index, { lagDays: link.lagDays + 1 })}
              >
                <PlusIcon />
              </button>
              <button
                type="button"
                aria-label={`Remove the link from ${from?.name ?? 'this task'}`}
                className="btn btn-sm btn-ghost btn-icon"
                onClick={() => setLinks((current) => current.filter((_, at) => at !== index))}
              >
                <CloseIcon />
              </button>
            </div>
          );
        })}
        {linkable.length > 0 && (
          <Select
            aria-label="Add a task this one follows"
            className="input-sm"
            placeholder="+ Add a task this one follows…"
            value=""
            onValueChange={(fromTaskId) =>
              setLinks((current) => [...current, { fromTaskId, type: 'FS', lagDays: 0 }])
            }
            options={linkable.map((item) => ({ value: item.id, label: item.name }))}
          />
        )}
        {error && <span className="text-caption text-danger">{error}</span>}
      </div>
    </Labelled>
  );
}
