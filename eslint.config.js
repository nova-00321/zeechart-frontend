import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import { readdirSync } from 'node:fs';

// #70: code outside a feature imports it only through its barrel (`features/<name>/index.ts`).
// Found next to this file, so ESLint run from another folder (an editor's workspace) still works.
const FEATURES = readdirSync(new URL('./src/features', import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const BARREL_MESSAGE =
  "Import another feature through its barrel ('../<feature>'), and export what is needed from its index.ts (#70).";
const MAX_DEPTH = 4; // folders inside a feature, plus one

// A file `depth` folders below `src/features/` reaches the features folder with `depth` `../`.
// Spec files may test a feature's internals; the store builds itself from the slice files on purpose.
const featureBoundaries = FEATURES.flatMap((feature) =>
  Array.from({ length: MAX_DEPTH }, (_, index) => {
    const depth = index + 1;
    return {
      files: [`src/features/${feature}/${'*/'.repeat(index)}*.{ts,tsx}`],
      ignores: ['**/*.spec.{ts,tsx}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex: `^(\\.\\./){${depth}}(?!${feature}/)[a-z-]+/.+`,
                message: BARREL_MESSAGE,
              },
            ],
          },
        ],
      },
    };
  }),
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
    // Pages, components and the rest of src: same rule, through `features/<name>`.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/features/**', 'src/store/**', '**/*.spec.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '(^|/)features/[a-z-]+/.+', message: BARREL_MESSAGE }] },
      ],
    },
  },
  prettier, // keep last: turns off rules that clash with Prettier
]);
