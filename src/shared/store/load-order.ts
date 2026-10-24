/**
 * Loads of one list (a fetch on opening a project, a refresh after a change) whose answers can land
 * in any order: going A → B → A quickly, the first load of A can answer after the second. Each load
 * takes a number when it starts; an answer is shown only when it is newer than the one shown, so an
 * older one landing late never puts older data back.
 */
export function loadOrder() {
  let started = 0;
  let shown = 0;
  return {
    /** A load begins: its number. */
    start: () => ++started,
    /** Whether load `n`'s answer is newer than what is shown; if so, it is now what is shown. */
    show: (n: number) => {
      if (n <= shown) return false;
      shown = n;
      return true;
    },
    /** Whether a newer load's answer than `n`'s is already shown. */
    outdated: (n: number) => n <= shown,
  };
}
