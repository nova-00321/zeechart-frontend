// The task-name limit, the same as the backend (backend #81, frontend #104): longer names don't fit
// on the chart's bars or in the task list. The server checks it whenever a name is sent; a task
// named before the limit keeps its name, so only a name being set or changed is held to it.
//
// Counted in characters, as the server counts (an emoji is one), and cut the same way, so a copy
// never ends in half an emoji.

export const TASK_NAME_MAX = 40;

const COPY_SUFFIX = ' (copy)';

/** A name's length as the server counts it. */
export const nameLength = (name: string) => Array.from(name).length;

/** A name cut to the limit (a copied task keeps its name, shortened when it is longer). */
export function fitName(name: string): string {
  const characters = Array.from(name);
  return characters.length <= TASK_NAME_MAX
    ? name
    : characters.slice(0, TASK_NAME_MAX).join('').trimEnd();
}

/** A duplicate's name: "<name> (copy)", the name shortened so the whole stays within the limit. */
export function copyName(name: string): string {
  const room = TASK_NAME_MAX - COPY_SUFFIX.length;
  return `${Array.from(name).slice(0, room).join('').trimEnd()}${COPY_SUFFIX}`;
}
