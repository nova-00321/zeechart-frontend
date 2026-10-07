import ChartControlBarPlaceholder from './ChartControlBarPlaceholder';

// Temporary: reserves the timeline chart (frontend tickets #17 and #18). The control bar is
// the top row of this same panel, and the chart area below it grows to fill whatever height
// is left on the page.
export default function ChartBoardPlaceholder() {
  return (
    <section
      aria-label="Chart"
      className="flex min-h-80 flex-1 flex-col rounded-xl border border-dashed border-line-strong bg-field"
    >
      <ChartControlBarPlaceholder />
      <div aria-label="Timeline" className="flex-1" />
    </section>
  );
}
