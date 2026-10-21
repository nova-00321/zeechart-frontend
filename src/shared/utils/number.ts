/** `n` held between `min` and `max`. */
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** `n` held between 0 and 1 (a position within a box). */
export const clamp01 = (n: number) => clamp(n, 0, 1);
