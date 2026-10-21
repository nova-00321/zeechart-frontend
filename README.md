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

| Script                               | What it does                                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------- |
| `npm run dev`                        | Dev server on port 5173, with hot reload.                                         |
| `npm run build`                      | Type-checks, then builds to `dist/`.                                              |
| `npm run check:bundle`               | After a build: fails when the first page's JavaScript grows past budget.          |
| `npm test`                           | Unit and component tests (Vitest, Testing Library).                               |
| `npm run lint` / `npm run typecheck` | ESLint (including the module-boundary rules), and TypeScript.                     |
| `npm run format` / `format:check`    | Prettier.                                                                         |
| `npm run api:types`                  | Regenerates `src/shared/api/types/schema.d.ts` from the backend's `openapi.json`. |
| `npm run api:types:live`             | The same, from a running backend (`/docs-json`).                                  |

CI runs lint, typecheck, tests, build and the bundle check on every pull request.

## Where things are

- `src/app/`: the entry point, the router and its guards.
- `src/pages/`: one folder per route (`Board`, `NotFound`, `StyleGuide`). `StyleGuide` is the
  design-token and component style guide, routed at `/style-guide` in `npm run dev` only (never in a build).
- `src/modules/<name>/`: one folder per function (auth, chart, tasks, dependencies, events,
  projects, members, revisions, live-sync), all laid out the same way: `components/` (UI),
  `hooks/`, `lib/` (plain logic), a `*-slice.ts` (its state) and an `index.ts`. A module with a lot of
  state splits it into `slices/` (`tasks/`), and `chart/` keeps its own `lib/layout`, `lib/interactions`
  and `lib/konva-patches`. Other code imports
  a module only through its `index.ts`. The slices are what the app store
  (`src/shared/store/app-store.ts`) is built from, and only slices call the API. The app store sits in
  `shared/` on purpose: every module reads it (`useAppStore`) and it composes every slice, so it can't
  belong to either side.
- `src/shared/`: what every module uses.
  - `api/`: `send(verb, route, { params, body })` (`index.ts`), the routes (`routes.ts`), what a
    failure says (`messages.ts`), the client, errors, token and row versions (`core/`) and the
    types (`types/`).
  - `store/`: the app store, the toast store and the message store (every message the app tells).
  - `ui/`: building blocks, laid out like a module: `components/` (inputs, selects, date pickers,
    dialogs, the theme switch...), `hooks/`, `lib/` (the calendar's styling). `icons/` next to it.
  - `theme/`: design tokens, and the light and dark themes.
  - `utils/`: plain helpers any module may use: days and date formats (`date.ts`, `date-format.ts`,
    with the one `DAY_MS`), `localStorage` that never throws (`storage.ts`), `timeAgo` (`time.ts`),
    `clamp` (`number.ts`).
  - `test/`: test setup and helpers (`api-mocks.ts` stands in for `send` in the slice and screen
    tests), and the naming-rule checks (`conventions.spec.ts`).

Naming: components `PascalCase.tsx` (one component: default export), hooks `use-kebab-case.ts`,
state `*-slice.ts`. `src/shared/test/conventions.spec.ts` checks these.

## Docs

- `docs/`: notes on parts of the frontend.
- The backend's `docs/` describe the API, realtime updates, conflicts and the history.
