// Temporary: reserves the toolbar at the top of the chart panel for zoom, date range and
// "jump to today" (frontend ticket #22). It lives inside ChartBoardPlaceholder.
export default function ChartControlBarPlaceholder() {
  return (
    <div
      role="toolbar"
      aria-label="Chart controls"
      className="min-h-12 border-b border-dashed border-line-strong px-card-x py-2"
    />
  );
}
