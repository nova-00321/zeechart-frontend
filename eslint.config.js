import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import { readdirSync } from 'node:fs';

// #70: code outside a module imports it only through its barrel (`modules/<name>/index.ts`). The
// modules are the folders of src/modules (auth, tasks, ...). Found next to this file, so ESLint run
// from another folder (an editor's workspace) still works.
const FEATURES = readdirSync(new URL('./src/modules', import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const BARREL_MESSAGE =
  "Import another feature through its barrel ('../<feature>'), and export what is needed from its index.ts (#70).";
const MAX_DEPTH = 4; // folders inside a feature, plus one

// #71: only a feature's slice (`*-slice.ts`) calls the API (`send` from src/api); components and
// the rest call the slice's actions. The token (core/session.ts) and the row versions
// (core/row-versions.ts) only hook into the client.
const API_MESSAGE =
  "Only a feature's slice calls the API: add an action to the slice (*-slice.ts) and call that (#71).";
const API_PATTERNS = [
  { regex: '(^|/)api(/index)?$', message: API_MESSAGE },
  { regex: '(^|/)api/core/client$', importNames: ['api'], message: API_MESSAGE },
];
const SLICES = ['*-slice.ts'];

// #72: an API module turns an answer into its data or an ApiError with call() / callNoContent()
// (api/core/errors.ts), not by hand: one place decides the messages (the server's reason, a fixed text
// per status, no server, a conflict).
const API_BOILERPLATE_MESSAGE =
  'Use call() or callNoContent() from ./core/errors: they read the answer and make the ApiError (#72).';

/** `no-restricted-imports` with these patterns (one rule per file: a later block replaces it). */
const restrict = (patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

// A file `depth` folders below `src/modules/<name>/` reaches src/modules with `depth + 1` `../`.
// Spec files may test a feature's internals; the store builds itself from the slice files on purpose.
// Each slice gets the barrel rule alone, after its folder's block (which also has the API rule).
const featureBoundaries = FEATURES.flatMap((feature) =>
  Array.from({ length: MAX_DEPTH }, (_, index) => {
    const folder = `src/modules/${feature}/${'*/'.repeat(index)}`;
    const others = FEATURES.filter((other) => other !== feature).join('|');
    const barrel = {
      regex: `^(\\.\\./){${index + 1}}(${others})/.+`,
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
  globalIgnores(['dist', 'src/shared/api/types/schema.d.ts']),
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
    // Pages, components and the rest of src: the same rules, through `<feature>`.
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/modules/**',
      'src/shared/store/**',
      'src/shared/api/**',
      'src/shared/test/**',
      '**/*.spec.{ts,tsx}',
    ],
    rules: restrict([
      { regex: `(^|/)modules/(${FEATURES.join('|')})/.+`, message: BARREL_MESSAGE },
      ...API_PATTERNS,
    ]),
  },
  {
    files: ['src/shared/api/*.ts'],
    ignores: ['**/*.spec.ts'],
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
