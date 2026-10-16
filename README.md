# ZeeChart (frontend)

The web app of ZeeChart, a shared Gantt chart: projects and their tasks, groups, links between
tasks and events on a timeline, edited by several people at once. Changes made in another tab or by
someone else appear live; every change can be undone, redone, and found again in the history and in
saved versions.

React 19, TypeScript, Vite, Zustand, Tailwind CSS. The chart is `@xpyjs/gantt-react` (drawn with
Konva). The API is the [ZeeChart backend](https://github.com/nova-0321/ZeeChart-backend) (NestJS);
live updates come over socket.io.

## Getting started

Needs Node 24 and the backend running (see its README).

```sh
npm install
cp .env.example .env   # VITE_API_BASE_URL: where the backend is (http://localhost:3000)
npm run dev            # http://127.0.0.1:5173
```

## Scripts

| Script                               | What it does                                                             |
| ------------------------------------ | ------------------------------------------------------------------------ |
| `npm run dev`                        | Dev server on port 5173, with hot reload.                                |
| `npm run build`                      | Type-checks, then builds to `dist/`.                                     |
| `npm run check:bundle`               | After a build: fails when the first page's JavaScript grows past budget. |
| `npm test`                           | Unit and component tests (Vitest, Testing Library).                      |
| `npm run lint` / `npm run typecheck` | ESLint (including the feature-boundary rules), and TypeScript.           |
| `npm run format` / `format:check`    | Prettier.                                                                |
| `npm run api:types`                  | Regenerates `src/api/schema.d.ts` from the backend's `openapi.json`.     |
| `npm run api:types:live`             | The same, from a running backend (`/docs-json`).                         |

CI runs lint, typecheck, tests, build and the bundle check on every pull request.

## Where things are

- `src/app/`: the entry point, the router and its guards.
- `src/pages/`: one folder per route (`Board`, `NotFound`). `pages/dev/` holds the design-token
  sample page, routed at `/token-sample` in `npm run dev` only (never in a build).
- `src/features/<name>/`: one folder per feature (auth, chart, tasks, dependencies, events,
  projects, members, revisions, live-sync, theme). Other code imports a feature only through its
  `index.ts`; its state is a `*-slice.ts` that the app store (`src/store/app-store.ts`) is built
  from, and only slices call the API.
- `src/api/`: one module per resource, on the typed client (`client.ts`, `openapi-fetch`).
  `errors.ts` turns answers into data or an `ApiError`; `row-versions.ts` adds the conflict checks
  (If-Match, the "someone changed this meanwhile" dialog).
- `src/components/ui/`: shared building blocks (inputs, selects, date pickers, dialogs...).
- `src/theme/`: design tokens and the light and dark themes.

Naming: components `PascalCase.tsx` (one component: default export), hooks `use-kebab-case.ts`,
state `*-slice.ts`. `src/conventions.spec.ts` checks these.

## Docs

- `docs/`: notes on parts of the frontend.
- The backend's `docs/` describe the API, realtime updates, conflicts and the history.
