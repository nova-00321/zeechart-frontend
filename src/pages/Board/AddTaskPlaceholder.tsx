// Temporary: reserves the "add task" area under the project board for ticket #25
// (task name, date range, priority, Create Task).
export default function AddTaskPlaceholder() {
  return (
    <section
      aria-labelledby="add-task-heading"
      className="flex min-h-28 min-w-0 flex-col gap-1 rounded-xl border border-dashed border-line-strong bg-field px-card-x py-card-y"
    >
      <h2 id="add-task-heading" className="text-lead text-ink">
        Add task
      </h2>
    </section>
  );
}
