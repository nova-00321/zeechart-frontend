// Temporary: reserves the task board (ticket #25) in the top section, as tall as the other
// two boards.
export default function TaskBoardPlaceholder() {
  return (
    <section
      aria-label="Tasks"
      className="h-full min-h-48 min-w-0 rounded-xl border border-dashed border-line-strong bg-field md:col-span-2 xl:col-span-1"
    />
  );
}
