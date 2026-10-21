// The browser's localStorage, for what is only remembered as a convenience (the sign-in token, the
// theme, which notifications were seen). Storage can be missing or refuse (a private window,
// blocked site data): then nothing is remembered and nothing throws; the app goes on without it.

/** The stored value, or null when there is none or storage can't be read. */
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Remembers `value`; does nothing where storage refuses. */
export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered.
  }
}

/** Forgets `key`; does nothing where storage refuses. */
export function removeStored(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Not forgotten.
  }
}
