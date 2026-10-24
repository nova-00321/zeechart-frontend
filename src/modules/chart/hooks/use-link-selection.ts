import type { ILink } from '@xpyjs/gantt-react';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Dependency, DependencyType, Task } from '../../../shared/api/types';
import { useAppStore } from '../../../shared/store/app-store';
import { isLinkBroken, type LinkNoticeState } from '../../dependencies';
import { chartHover } from '../lib/interactions/chart-hover';
import { scrollLeftOf, scrollToPosition, scrollTopOf } from '../lib/interactions/chart-scroll';
import { clearLinkSelection, onChartDraw } from '../lib/konva-patches/chart-konva';
import { isLocked } from '../lib/layout/chart-dimensions';
import { useOnLock } from './use-on-lock';

interface LinkSelection {
  tasks: readonly Task[];
  dependencies: readonly Dependency[];
  colors: { danger: string; muted: string };
  instanceOf: () => unknown;
  pointer: RefObject<{ x: number; y: number }>;
}

/** The chart refuses some links itself, before the server is asked: what to say for each. */
const CHART_REFUSALS: Record<string, string> = {
  LINK_CYCLE: 'That link would make the tasks wait for each other.',
  LINK_EXIST: 'These two tasks are already linked.',
  LINK_SAME: 'A task cannot be linked to itself.',
  LINK_NOT_ALLOWED: 'These tasks cannot be linked this way.',
  TASK_NOT_FOUND: 'Drop the link on the edge of another task.',
  LINK_INVALID_ARG: 'The link needs two tasks.',
};

/**
 * Links (arrows between bars). Hovering a bar shows a dot at each end; dragging from one dot to
 * another bar links the two tasks. The chart only reports the gesture: the link is saved through
 * the store and drawn from the store's list, so the arrow appears when the API has accepted it.
 * Clicking a line selects it (drawn thicker) and opens its control; Delete removes it, Esc lets go.
 * The selected lines are kept here only: others use `clearLinks` and `justSelectedLink`.
 */
export function useLinkSelection({
  tasks,
  dependencies,
  colors,
  instanceOf,
  pointer,
}: LinkSelection) {
  const links = useMemo(() => {
    const byId = new Map(tasks.map((task) => [task.id, task]));
    return dependencies.flatMap((link) => {
      const from = byId.get(link.fromTaskId);
      const to = byId.get(link.toTaskId);
      if (!from || !to) return [];
      return [
        {
          id: link.id,
          from: link.fromTaskId,
          to: link.toTaskId,
          type: link.type,
          // An arrow turns red when the dates no longer respect it.
          color: isLinkBroken(link, from, to) ? colors.danger : colors.muted,
        },
      ];
    });
  }, [dependencies, tasks, colors]);

  // The selected links (a click on a line selects it) and when that last happened. A selected
  // line is drawn thicker by the chart; clearing puts it back to normal.
  const selectedLinks = useRef<string[]>([]);
  const lastLinkSelect = useRef(0);
  const clearLinks = useCallback(() => {
    selectedLinks.current = [];
    clearLinkSelection(instanceOf());
  }, [instanceOf]);
  /** Whether a line was picked out a moment ago (that click reaches the chart's own click too). */
  const justSelectedLink = () => performance.now() - lastLinkSelect.current <= 400;

  // The link being edited (opened by clicking its line, or right-clicking it) and the message
  // about a link that was refused. Both sit where the pointer was, near the line in question.
  const [linkControl, setLinkControl] = useState<{ id: string; x: number; y: number } | null>(null);
  const [linkNotice, setLinkNotice] = useState<LinkNoticeState | null>(null);
  useOnLock(() => setLinkControl(null));
  const closeLinkControl = useCallback(() => setLinkControl(null), []);
  // Stable, or the notice's timer would start over on every render (each mouse move redraws).
  const closeLinkNotice = useCallback(() => setLinkNotice(null), []);
  const refuse = useCallback((title: string, message: string, at: { x: number; y: number }) => {
    setLinkNotice({ title, message, ...at });
  }, []);

  const onCreateLink = (link: { from: string; to: string; type?: string }) => {
    const at = { ...pointer.current };
    setLinkNotice(null);
    void useAppStore
      .getState()
      .createDependency(link.from, link.to, link.type as DependencyType)
      .then((message) => message && refuse('Link not created.', message, at));
  };
  // Clicking a line selects it and opens its control; selecting nothing closes it again.
  const onSelectLink = (add: ILink | null, _cancel: unknown, all: ILink[]) => {
    lastLinkSelect.current = performance.now();
    selectedLinks.current = all.flatMap((link) => (link.id ? [link.id] : []));
    // Locked: a line can still be picked out, but its control (which edits it) does not open.
    if (add?.id && !isLocked()) setLinkControl({ id: add.id, ...pointer.current });
    else if (all.length === 0) setLinkControl(null);
  };
  const onContextMenuLink = (event: MouseEvent, link: ILink) => {
    if (!link.id) return;
    event.preventDefault();
    if (isLocked()) return;
    chartHover.set(null);
    setLinkControl({ id: link.id, x: event.clientX, y: event.clientY });
  };
  // The chart refuses some links itself (a loop, a duplicate, a link to the same task) before the
  // server is asked; say so in the same place as a server refusal.
  const onChartError = (type: string) => {
    if (!type.startsWith('LINK_') && type !== 'TASK_NOT_FOUND') return;
    refuse('Link not created.', CHART_REFUSALS[type] ?? 'The link is not allowed.', {
      ...pointer.current,
    });
  };

  // When the chart is rebuilt (see chartEpoch, a fallback) the new one starts at the top left
  // with nothing selected. Where the old one was scrolled is noted after every draw; the first draw
  // of a new chart puts the view back and forgets the selected link. (On another project the jump
  // to today follows, once its tasks have arrived, so the old view does not stay.)
  useEffect(() => {
    const seen: { instance: unknown; x: number; y: number } = { instance: null, x: 0, y: 0 };
    return onChartDraw(() => {
      const instance = instanceOf();
      if (!instance) return;
      if (instance === seen.instance) {
        seen.x = scrollLeftOf(instance);
        seen.y = scrollTopOf(instance);
        return;
      }
      const rebuilt = seen.instance !== null;
      seen.instance = instance;
      if (!rebuilt) return;
      selectedLinks.current = [];
      setLinkControl(null);
      if (seen.x > 0 || seen.y > 0) scrollToPosition(instance, { x: seen.x, y: seen.y });
    });
  }, [instanceOf]);
  // Delete or Backspace removes the line that is selected; Esc lets go of it.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && selectedLinks.current.length > 0) {
        clearLinks();
        setLinkControl(null);
        return;
      }
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]'))
        return;
      const ids = [...selectedLinks.current];
      if (ids.length === 0 || isLocked()) return;
      clearLinks();
      setLinkControl(null);
      const at = { ...pointer.current };
      ids.forEach(
        (id) =>
          void useAppStore
            .getState()
            .removeDependency(id)
            .then((message) => message && refuse('Link not removed.', message, at)),
      );
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [refuse, clearLinks, pointer]);

  return {
    links,
    clearLinks,
    justSelectedLink,
    linkControl,
    closeLinkControl,
    linkNotice,
    closeLinkNotice,
    refuse,
    onCreateLink,
    onSelectLink,
    onContextMenuLink,
    onChartError,
  };
}
