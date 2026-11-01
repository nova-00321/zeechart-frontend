// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ProjectEvent } from '../../../shared/api/types';
import { EventStrip } from './EventLayer';

// Dragging an event's edge (#66): a new draft re-renders the chart twice (the board, then the
// events' layout), so only a move onto other dates may send one, as the body drag already does.

// A timeline of 30 pixels a day from 2026-11-01, without a canvas.
const DAY = 30;
const FIRST = Date.UTC(2026, 10, 1);
const dayAt = (index: number) => new Date(FIRST + index * 86_400_000).toISOString().slice(0, 10);
vi.mock('../lib/layout/chart-axis', async (original) => ({
  ...(await original<object>()),
  leftOfDay: (_: unknown, iso: string) => ((Date.parse(iso) - FIRST) / 86_400_000) * DAY,
  dayAtLeft: (_: unknown, x: number) => dayAt(Math.floor(x / DAY)),
  scrollOf: () => ({ x: 0, y: 0 }),
}));

const EVENT = {
  id: 'e1',
  name: 'Launch week',
  color: '#2a78d6',
  startDate: '2026-11-03',
  endDate: '2026-11-05',
} as ProjectEvent;

beforeAll(() => {
  Element.prototype.setPointerCapture ??= () => undefined;
  Element.prototype.releasePointerCapture ??= () => undefined;
});

const renderStrip = () => {
  const onDraft = vi.fn();
  const onCommit = vi.fn();
  render(
    <EventStrip
      layout={{
        chart: { left: 0, top: 0, width: 900, height: 400 },
        boxes: { e1: { left: 2 * DAY, width: 3 * DAY } },
      }}
      events={[EVENT]}
      headerHeight={48}
      rowHeight={44}
      instanceOf={() => ({})}
      onCreate={vi.fn()}
      onEdit={vi.fn()}
      onDraft={onDraft}
      onCommit={onCommit}
    />,
  );
  const bar = screen.getByRole('button', { name: /Event Launch week/ });
  const [startGrip, endGrip] = bar.querySelectorAll<HTMLElement>('span[role="presentation"]');
  return { onDraft, onCommit, startGrip: startGrip!, endGrip: endGrip! };
};

/** The pointer at `x` pixels into the timeline (the boundary nearest to it is the new edge). */
const at = (x: number) => ({ clientX: x, pointerId: 1, button: 0 });

describe('dragging an event edge', () => {
  it('sends a draft only when the dates change, not on every move', () => {
    const { onDraft, endGrip } = renderStrip();
    fireEvent.pointerDown(endGrip, at(5 * DAY));
    // Still on its own end (the 5th): nothing to show.
    fireEvent.pointerMove(endGrip, at(5 * DAY + 3));
    // Onto the 6th, three moves within it: one draft.
    fireEvent.pointerMove(endGrip, at(6 * DAY + 2));
    fireEvent.pointerMove(endGrip, at(6 * DAY + 5));
    fireEvent.pointerMove(endGrip, at(6 * DAY + 9));
    // Onto the 7th: one more.
    fireEvent.pointerMove(endGrip, at(7 * DAY + 4));
    expect(onDraft.mock.calls.map(([draft]) => draft?.endDate)).toEqual([
      '2026-11-06',
      '2026-11-07',
    ]);
  });

  it('back onto its own dates: shown again (that is a change from the last draft)', () => {
    const { onDraft, startGrip } = renderStrip();
    fireEvent.pointerDown(startGrip, at(2 * DAY));
    fireEvent.pointerMove(startGrip, at(1 * DAY));
    fireEvent.pointerMove(startGrip, at(2 * DAY + 1));
    expect(onDraft.mock.calls.map(([draft]) => draft?.startDate)).toEqual([
      '2026-11-02',
      '2026-11-03',
    ]);
  });

  it('a drop on new dates still saves them; the next drag starts afresh', () => {
    const { onDraft, onCommit, endGrip } = renderStrip();
    fireEvent.pointerDown(endGrip, at(5 * DAY));
    fireEvent.pointerMove(endGrip, at(6 * DAY + 2));
    fireEvent.pointerUp(endGrip, at(6 * DAY + 2));
    expect(onCommit).toHaveBeenCalledWith({
      id: 'e1',
      startDate: '2026-11-03',
      endDate: '2026-11-06',
    });

    onDraft.mockClear();
    fireEvent.pointerDown(endGrip, at(5 * DAY));
    fireEvent.pointerMove(endGrip, at(6 * DAY + 2));
    expect(onDraft).toHaveBeenCalledTimes(1);
  });
});

// #106: no two events share a day (backend #84), so the lane is one line of full-height bars.
describe('the events lane', () => {
  it('draws every event on one line at full height, even two crossing during a drag', () => {
    const other = {
      ...EVENT,
      id: 'e2',
      name: 'Review',
      startDate: '2026-11-04',
      endDate: '2026-11-08',
    };
    const later = {
      ...EVENT,
      id: 'e3',
      name: 'Ship',
      startDate: '2026-11-10',
      endDate: '2026-11-10',
    };
    render(
      <EventStrip
        layout={{
          chart: { left: 0, top: 0, width: 900, height: 400 },
          boxes: {
            e1: { left: 2 * DAY, width: 3 * DAY },
            e2: { left: 3 * DAY, width: 5 * DAY },
            e3: { left: 9 * DAY, width: DAY },
          },
        }}
        events={[EVENT, other, later]}
        headerHeight={48}
        rowHeight={44}
        instanceOf={() => ({})}
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        onDraft={vi.fn()}
        onCommit={vi.fn()}
      />,
    );
    const bars = screen.getAllByRole('button', { name: /^Event / });
    expect(bars.map((bar) => [bar.style.top, bar.style.height])).toEqual([
      ['4px', '26px'],
      ['4px', '26px'],
      ['4px', '26px'],
    ]);
  });
});
