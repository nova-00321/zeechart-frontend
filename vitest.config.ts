import { defineConfig } from 'vitest/config';

// Narrow on purpose: this project has no broader test setup yet (no jsdom/React Testing Library),
// so only specs that don't need a DOM belong here for now (see chart-library-guard.spec.ts).
export default defineConfig({
  resolve: {
    alias: {
      // Konva's package.json "main" field points at lib/index-node.js, which requires the native
      // `canvas` package we don't install; Vitest runs tests in Node, so it takes that path by
      // default and ignores the "browser" field bundlers use. This points `import ... from 'konva'`
      // at the exact file the app itself actually bundles in the browser (konva's "browser" field),
      // so chart-library-guard.spec.ts exercises the real code path, not a different build of it.
      konva: 'konva/lib/index.js',
    },
  },
  test: {
    include: ['src/**/*.spec.ts'],
  },
});
