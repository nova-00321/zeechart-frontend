import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';

/** A library's files in node_modules (any path separator). */
const lib = (names: string) => new RegExp(`node_modules[\\\\/](${names})[\\\\/]`);

/**
 * For scripts/check-bundle.mjs: which modules each chunk holds and which chunks it loads, written
 * next to the build as `.vite/chunks.json`. Only when BUNDLE_REPORT is set (never in a deploy).
 */
const chunkReport = (): Plugin => ({
  name: 'chunk-report',
  apply: 'build',
  generateBundle(_, bundle) {
    const chunks = Object.values(bundle).flatMap((chunk) =>
      chunk.type === 'chunk'
        ? [
            [
              chunk.fileName,
              { isEntry: chunk.isEntry, imports: chunk.imports, modules: chunk.moduleIds },
            ],
          ]
        : [],
    );
    this.emitFile({
      type: 'asset',
      fileName: '.vite/chunks.json',
      source: JSON.stringify(Object.fromEntries(chunks)),
    });
  },
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), ...(process.env.BUNDLE_REPORT ? [chunkReport()] : [])],
  build: {
    rolldownOptions: {
      output: {
        // #63: the libraries in chunks of their own, which stay cached from one release to the next
        // (only the app's own chunks change). The board and the dev page load when first opened
        // (app/router), so sign-in loads only react and radix. React has a group of its own, made
        // first: a group also takes in what its modules use, so React would otherwise go into the
        // first group made, and in the chart's, sign-in would load the chart library to get it.
        // scripts/check-bundle.mjs (CI) fails if the chart reaches sign-in.
        codeSplitting: {
          groups: [
            { name: 'react', test: lib('react|react-dom|scheduler|react-router'), priority: 4 },
            { name: 'radix', test: lib('radix-ui|@radix-ui'), priority: 3 },
            { name: 'chart', test: lib('konva|@xpyjs'), priority: 2 },
            { name: 'day-picker', test: lib('react-day-picker|date-fns'), priority: 1 },
          ],
        },
      },
    },
  },
});
