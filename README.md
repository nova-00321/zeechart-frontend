# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
]);
```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x';
import reactDom from 'eslint-plugin-react-dom';

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
]);
```

## npm run api:types

This command only works if the backend folder sits right next to this one.

## Testing

`npm test` runs every test once (Vitest); CI runs it on every pull request. `npx vitest` keeps
running and reruns what changed.

- **Where:** next to the code, as `<name>.spec.ts` (logic) or `<name>.spec.tsx` (a component).
- **Logic tests** (the store, the API client, formatting) run in Node. Node has no
  `localStorage`: stub it with `memoryStorage()` from `src/test/helpers.ts` before loading
  modules that read it.
- **Component tests** render with React Testing Library into a DOM: start the file with
  `// @vitest-environment jsdom`, and click with `@testing-library/user-event`. Each test's page is
  taken down after it (`src/test/setup.ts`).
- **The server** is never reached: `answerRequests()` (`src/test/helpers.ts`) replaces `fetch` and
  records what the app sent. Call it before the API client is loaded (openapi-fetch keeps the
  `fetch` it finds then); see `src/api/row-versions.spec.ts`.
- **What to test** (team rule): a change to data gets a test of the normal case and of its main
  failure (refused, conflict, not found); anything two people (or two answers) can do at once gets
  a test of that race. A test should fail when the behaviour it covers is broken: check that once.
