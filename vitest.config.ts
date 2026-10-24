import { defineConfig } from 'vitest/config';

// Tests run in Node by default (logic: the store, the API client, formatting). A component test
// renders into a DOM: it starts with the line `// @vitest-environment jsdom` (see README, Testing).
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
    include: ['src/**/*.spec.ts', 'src/**/*.spec.tsx'],
    setupFiles: ['src/shared/test/setup.ts'],
    // The API's address, as the app reads it (import.meta.env): tests never reach it, they answer
    // its requests themselves (see src/shared/test/helpers.ts).
    env: { VITE_API_BASE_URL: 'http://api.test' },
  },
});
