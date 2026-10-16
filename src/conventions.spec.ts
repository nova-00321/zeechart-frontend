import { describe, expect, it } from 'vitest';

// The naming rules of the frontend (#74), checked on every file of src so they can't drift back:
// - a component file exports one component as its default, and a file of several pieces exports
//   them all by name (never a default next to other values);
// - a hook file is named use-kebab-case (use-project-route.ts), like the rest of src;
// - a feature's state (a zustand StateCreator) lives in a *-slice.ts file.

// Every source file of src (no specs, no generated API schema), read as text by Vite: keys like
// './features/auth/auth-slice.ts'.
const FILES = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.spec.{ts,tsx}', '!./**/*.d.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const sources = () => Object.keys(FILES);
const textOf = (path: string) => FILES[path]!;
const shown = (path: string) => `src/${path.slice(2)}`;
const fileName = (path: string) => path.split('/').pop()!;

/** The values a file exports (types and interfaces don't count), and whether one is the default. */
function exportsOf(text: string) {
  const named = [...text.matchAll(/^export (?:async )?(?:const|function|class|let) (\w+)/gm)].map(
    (match) => match[1]!,
  );
  const listed = [...text.matchAll(/^export \{([^}]*)\}/gm)].flatMap((match) =>
    match[1]!
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item && !item.startsWith('type ')),
  );
  return { named: [...named, ...listed], hasDefault: /^export default /m.test(text) };
}

describe('frontend naming conventions (#74)', () => {
  it('a file with one component exports it as its default; a file of several, all by name', () => {
    const wrong = sources()
      .filter((path) => path.endsWith('.tsx') && !fileName(path).startsWith('use-'))
      .flatMap((path) => {
        const { named, hasDefault } = exportsOf(textOf(path));
        const count = named.length + (hasDefault ? 1 : 0);
        if (count === 0) return []; // an entry point (main.tsx)
        if (count === 1 && !hasDefault) {
          return [`${shown(path)}: its one export (${named[0]}) should be the default`];
        }
        if (count > 1 && hasDefault) {
          return [`${shown(path)}: a default next to ${named.join(', ')}; export them all by name`];
        }
        return [];
      });
    expect(wrong).toEqual([]);
  });

  it('a hook file is named use-kebab-case', () => {
    const wrong = sources()
      .map(fileName)
      .filter(
        (name) =>
          /^use[A-Z]/.test(name) ||
          (name.startsWith('use-') && !/^use(-[a-z0-9]+)+\.tsx?$/.test(name)),
      );
    expect(wrong).toEqual([]);
  });

  it("a feature's state (a zustand StateCreator) lives in a *-slice.ts file", () => {
    const wrong = sources()
      .filter((path) => shown(path).startsWith('src/features/'))
      .filter((path) => /:\s*StateCreator</.test(textOf(path)))
      .filter((path) => !fileName(path).endsWith('-slice.ts'))
      .map(shown);
    expect(wrong).toEqual([]);
  });

  it('a date format is made in one place, components/ui/date-format.ts (#75)', () => {
    const wrong = sources()
      .filter((path) => shown(path) !== 'src/components/ui/date-format.ts')
      .filter((path) => /new Intl\.DateTimeFormat\(/.test(textOf(path)))
      .map(shown);
    expect(wrong).toEqual([]);
  });

  it('the board is reloaded (tasks, events, projects) in one place, the revisions slice (#75)', () => {
    const wrong = sources()
      .filter((path) => shown(path) !== 'src/features/revisions/revisions-slice.ts')
      .filter((path) =>
        ['refreshTasks()', 'refreshEvents()', 'refreshProjects()'].every((call) =>
          textOf(path).includes(call),
        ),
      )
      .map(shown);
    expect(wrong).toEqual([]);
  });

  it('finds what it checks (so a moved src can not make it pass by finding nothing)', () => {
    const files = sources().map(shown);
    expect(files).toContain('src/components/ui/Input.tsx');
    expect(files).toContain('src/features/auth/auth-slice.ts');
    expect(files).toContain('src/features/theme/use-theme-mode.ts');
  });
});
