// The same checks as the backend (#31), so most mistakes show before anything is sent. The server
// checks again; its answer is shown when it disagrees.

export const NAME_MAX = 100;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

// Enough to catch typos ("name@", "name.example.com"); the server has the final say.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function nameError(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return 'Enter your name.';
  if (trimmed.length > NAME_MAX) return `Use at most ${NAME_MAX} characters.`;
  return undefined;
}

export function emailError(email: string): string | undefined {
  const trimmed = email.trim();
  if (!trimmed) return 'Enter your email.';
  if (!EMAIL.test(trimmed)) return 'Enter a valid email, like name@example.com.';
  return undefined;
}

/** For a new password (sign-up): the length rules. */
export function newPasswordError(password: string): string | undefined {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  return undefined;
}
