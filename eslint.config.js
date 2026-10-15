import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import { readdirSync, readFileSync } from 'node:fs';

// #70: code outside a feature imports it only through its barrel (`features/<name>/index.ts`).
// Found next to this file, so ESLint run from another folder (an editor's workspace) still works.
const FEATURES = readdirSync(new URL('./src/features', import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const BARREL_MESSAGE =
  "Import another feature through its barrel ('../<feature>'), and export what is needed from its index.ts (#70).";
const MAX_DEPTH = 4; // folders inside a feature, plus one

// #71: only a feature's slice (`*-slice.ts`, auth's `auth-store.ts`) calls the API; components and
// the rest call the slice's actions. The modules that call the server are the ones in src/api that
// send requests with its client (`api.GET(…)`, `api.POST(…)`, …): found, so a new one is covered
// too. The token (session.ts) and the row versions (row-versions.ts) only hook into the client.
const API_DIR = new URL('./src/api/', import.meta.url);
const API_CALLS = readdirSync(API_DIR)
  .filter((file) => /^[a-z-]+\.ts$/.test(file))
  .filter((file) =>
    /\bapi\.(GET|POST|PUT|PATCH|DELETE)\(/.test(readFileSync(new URL(file, API_DIR), 'utf8')),
  )
  .map((file) => file.replace(/\.ts$/, ''));
const API_MESSAGE =
  "Only a feature's slice calls the API: add an action to the slice (*-slice.ts) and call that (#71).";
const API_PATTERNS = [
  { regex: `(^|/)api/(${API_CALLS.join('|')})$`, message: API_MESSAGE },
  { regex: '(^|/)api/client$', importNames: ['api'], message: API_MESSAGE },
];
const SLICES = ['*-slice.ts', '*-store.ts'];

// #72: an API module turns an answer into its data or an ApiError with call() / callNoContent()
// (api/errors.ts), not by hand: one place decides the messages (the server's reason, a fixed text
// per status, no server, a conflict).
const API_BOILERPLATE_MESSAGE =
  'Use call() or callNoContent() from ./errors: they read the answer and make the ApiError (#72).';

/** `no-restricted-imports` with these patterns (one rule per file: a later block replaces it). */
const restrict = (patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

// A file `depth` folders below `src/features/` reaches the features folder with `depth` `../`.
// Spec files may test a feature's internals; the store builds itself from the slice files on purpose.
// Each slice gets the barrel rule alone, after its folder's block (which also has the API rule).
const featureBoundaries = FEATURES.flatMap((feature) =>
  Array.from({ length: MAX_DEPTH }, (_, index) => {
    const folder = `src/features/${feature}/${'*/'.repeat(index)}`;
    const barrel = {
      regex: `^(\\.\\./){${index + 1}}(?!${feature}/)[a-z-]+/.+`,
      message: BARREL_MESSAGE,
    };
    return [
      {
        files: [`${folder}*.{ts,tsx}`],
        ignores: ['**/*.spec.{ts,tsx}'],
        rules: restrict([barrel, ...API_PATTERNS]),
      },
      { files: SLICES.map((slice) => folder + slice), rules: restrict([barrel]) },
    ];
  }).flat(),
);

export default defineConfig([
  globalIgnores(['dist', 'src/api/schema.d.ts']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: { globals: globals.browser },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  ...featureBoundaries,
  {
    // Pages, components and the rest of src: the same rules, through `features/<name>`.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/features/**', 'src/store/**', 'src/api/**', 'src/test/**', '**/*.spec.{ts,tsx}'],
    rules: restrict([
      { regex: '(^|/)features/[a-z-]+/.+', message: BARREL_MESSAGE },
      ...API_PATTERNS,
    ]),
  },
  {
    files: ['src/api/*.ts'],
    ignores: ['src/api/errors.ts', '**/*.spec.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='ApiError']", message: API_BOILERPLATE_MESSAGE },
        {
          selector: 'CallExpression[callee.name=/^(failureMessage|messageFromBody|request)$/]',
          message: API_BOILERPLATE_MESSAGE,
        },
      ],
    },
  },
  prettier, // keep last: turns off rules that clash with Prettier
]);
