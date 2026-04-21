---
description: "Task list for Todo App MVP (001-todo-app-mvp)"
---

# Tasks: Todo App MVP

**Input**: Design documents from `/specs/001-todo-app-mvp/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/openapi.yaml`, `quickstart.md`

**Tests**: INCLUDED. Minimum Vitest coverage is explicitly required by `research.md` §12 and is baked into the project structure in `plan.md` (`apps/backend/test/`, `apps/frontend/test/`). Tasks below keep tests per user story so each story ships with its own verifiable slice.

**Organization**: Tasks are grouped by user story to enable independent implementation, testing, and delivery. User-story priority order used here: **US1 (P1) → US2 (P2) → US4 (P2) → US3 (P3)**. US2 precedes US4 because US2 is the baseline "completion" behavior all other stories implicitly assume; US4 is the second P2 (due-date scheduling) added in constitution v1.1.0.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on other incomplete tasks)
- **[Story]**: US1 / US2 / US3 / US4 — which user story the task belongs to
- Exact file paths are included in every task

## Path Conventions

Monorepo with npm workspaces (`plan.md` §Project Structure):

- **Backend (Fastify + TS)**: `apps/backend/src/`, `apps/backend/test/`
- **Frontend (Vite + React + TS)**: `apps/frontend/src/`, `apps/frontend/test/`
- **DB schema bootstrap**: `apps/backend/src/db/init.sql`
- **Contracts**: `specs/001-todo-app-mvp/contracts/openapi.yaml` (source of truth for request/response shapes)
- **Docker**: `docker-compose.yml` at repo root, per-app `Dockerfile`s, `apps/frontend/nginx.conf`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Monorepo skeleton — workspaces, TS config, env template, app scaffolds. No runtime behavior yet.

- [X] T001 Create monorepo root files: `package.json` (with `"workspaces": ["apps/*"]`), `tsconfig.base.json` (shared strict TS compiler options), `.gitignore`, `.dockerignore`, and `README.md` pointing to `specs/001-todo-app-mvp/quickstart.md`
- [X] T002 [P] Scaffold backend workspace at `apps/backend/` with `package.json` (deps: `fastify`, `@fastify/cors`, `pg`; devDeps: `typescript`, `tsx`, `vitest`, `@types/node`, `@types/pg`), `tsconfig.json` extending `../../tsconfig.base.json`, and empty source tree (`apps/backend/src/`, `apps/backend/src/db/`, `apps/backend/src/todos/`, `apps/backend/test/`)
- [X] T003 [P] Scaffold frontend workspace at `apps/frontend/` (Vite + React + TS): `package.json` (deps: `react`, `react-dom`; devDeps: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `@testing-library/react`, `jsdom`), `tsconfig.json` extending `../../tsconfig.base.json`, `vite.config.ts` with dev-server `/api` proxy to `http://localhost:3000` and `server.port=5173`, `index.html`, and empty `apps/frontend/src/` and `apps/frontend/test/` folders
- [X] T004 [P] Wire root `package.json` orchestration scripts (`dev`, `build`, `test`, `docker:up`, `docker:down`) using npm workspaces so that `npm run test` fan-outs to both apps per `plan.md` §Project Structure
- [X] T005 [P] Author `.env.example` at repo root documenting `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `PORT`, `LOG_LEVEL`, `CORS_ORIGIN`, `VITE_API_BASE_URL` per `specs/001-todo-app-mvp/quickstart.md` §Environment Variables

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Persistent schema, backend bootstrap, versioned API scaffold, shared frontend shell, and `docker compose up` plumbing. No user-story behavior lives here — every US phase plugs into this foundation.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Database

- [X] T006 Author `apps/backend/src/db/init.sql` creating the `todos` table with the **full** schema (`id uuid` + `gen_random_uuid()` default, `description` with `CHECK (char_length(btrim(description)) BETWEEN 1 AND 500)`, `completed boolean NOT NULL DEFAULT false`, `created_at timestamptz NOT NULL DEFAULT now()`, `due_date date NULL`), enable `pgcrypto`, and create `todos_created_at_desc_idx` — exactly as specified in `specs/001-todo-app-mvp/data-model.md` §Relational Schema
- [X] T007 [P] Implement `apps/backend/src/config.ts` loading and validating env (`DATABASE_URL`, `PORT`, `LOG_LEVEL`, `CORS_ORIGIN`); throw on missing required values; export a typed `Config`
- [X] T008 [P] Implement `apps/backend/src/db/pool.ts` exporting a shared `pg.Pool` singleton configured from `Config.DATABASE_URL` and configure the `pg` `DATE` (OID 1082) type parser to return the `YYYY-MM-DD` string form so `due_date` serializes without time/TZ per `research.md` §13 + `data-model.md` §Derived API Contract Mapping
- [X] T009 [P] Implement `apps/backend/src/db/bootstrap.ts` that reads `apps/backend/src/db/init.sql` and executes it in one transaction on startup (idempotent via `IF NOT EXISTS`)

### Backend bootstrap

- [X] T010 Implement `apps/backend/src/errors.ts` defining the structured error envelope `{ error: { code, message, details? } }`, an `AppError` class, and the code enum `VALIDATION_ERROR | NOT_FOUND | INTERNAL_ERROR` exactly per `specs/001-todo-app-mvp/contracts/openapi.yaml` `#/components/schemas/Error`
- [X] T011 Implement `apps/backend/src/server.ts` Fastify bootstrap: register `@fastify/cors` (origin from `Config.CORS_ORIGIN`), register a global `setErrorHandler` mapping Ajv validation errors to `VALIDATION_ERROR` (with `details.field`), mapping `AppError` to its code, and unknown errors to `INTERNAL_ERROR`; register a `setNotFoundHandler` returning `NOT_FOUND`; call `bootstrapDb()` (T009) before `app.listen()`; register the empty `todosRoutes` plugin from T014
- [X] T012 [P] Implement `GET /api/v1/health` handler inside `apps/backend/src/server.ts` returning `{ status: "ok", uptimeSeconds: process.uptime() }`, response validated against the OpenAPI `Health` schema (no [Story] label — health is shared infra, not story-scoped)
- [X] T013 [P] Add `apps/backend/test/health.test.ts` — Fastify `.inject()` smoke test: `GET /api/v1/health` returns 200 and body matches the `Health` schema
- [X] T014 Author `apps/backend/src/todos/schemas.ts` with reusable Fastify JSON schemas for (a) the `Todo` **response** object — `id`, `description`, `completed`, `createdAt`, `dueDate` (nullable, with `pattern: ^\\d{4}-\\d{2}-\\d{2}$`) — and (b) the shared `Error` response envelope, mirroring `specs/001-todo-app-mvp/contracts/openapi.yaml` `#/components/schemas/Todo` and `#/components/schemas/Error`. Request schemas (`CreateTodoRequest`, `UpdateTodoRequest`) are added in their respective US phases.
- [X] T015 Author `apps/backend/src/todos/repository.ts` skeleton exporting typed stubs `list()`, `create()`, `update()`, `remove()` and a `rowToTodo(row)` helper that maps DB `snake_case` → wire `camelCase` (including `due_date` → `dueDate`) per `data-model.md` §Derived API Contract Mapping
- [X] T016 Author `apps/backend/src/todos/routes.ts` as an empty Fastify plugin (`export default async function todosRoutes(app){}`) and register it on `/api/v1/todos` in `apps/backend/src/server.ts` so each US phase just adds routes into this plugin

### Frontend shell

- [X] T017 [P] Author `apps/frontend/src/api/todos.ts` typed client scaffold: `Todo` type (matching the OpenAPI schema including `dueDate: string | null`), `ApiError` class, and an internal `request<T>(path, init)` helper that centralizes `fetch`, reads `import.meta.env.VITE_API_BASE_URL`, and parses the structured error envelope from `errors.ts`
- [X] T018 [P] Author `apps/frontend/src/hooks/useTodos.ts` skeleton owning state `{ todos: Todo[], status: 'idle' | 'loading' | 'ready' | 'error', error: ApiError | null }` and exposing `refetch()`; no mutation methods yet (added by US phases)
- [X] T019 [P] Author state components: `apps/frontend/src/components/EmptyState.tsx`, `apps/frontend/src/components/LoadingState.tsx`, `apps/frontend/src/components/ErrorState.tsx` (with `onRetry` prop) — satisfying FR-011, FR-012, FR-013
- [X] T020 Author `apps/frontend/src/App.tsx` top-level layout that consumes `useTodos()` and branches on `status` into `LoadingState` / `ErrorState(onRetry=refetch)` / `EmptyState` / list area (list area renders nothing until US1 wires it); wire `apps/frontend/src/main.tsx` to mount `<App/>`; author base `apps/frontend/src/styles.css` with responsive tokens & layout primitives supporting 320px → 1920px per FR-015

### Docker / developer experience

- [X] T021 [P] Author `apps/backend/Dockerfile` (multi-stage Node 20 Alpine: stage 1 installs all deps + runs `tsc`, stage 2 copies `dist/` + production deps, runs as non-root `node`, exposes `3000`) per `research.md` §10
- [X] T022 [P] Author `apps/frontend/Dockerfile` (multi-stage: Node 20 Alpine build of `npm run build` → `nginx:alpine` runtime on port `80`) and `apps/frontend/nginx.conf` with SPA fallback (`try_files $uri /index.html`) and `/api/` reverse proxy to `backend:3000`
- [X] T023 Author `docker-compose.yml` at repo root with three services — `db` (`postgres:16-alpine`, named volume `pgdata`, `pg_isready` healthcheck), `backend` (builds `apps/backend/Dockerfile`, `depends_on: db: { condition: service_healthy }`), `frontend` (builds `apps/frontend/Dockerfile`, `depends_on: backend`) — host ports exactly as in `specs/001-todo-app-mvp/quickstart.md` §Service map (db 5432, backend 3000, frontend 8080)

**Checkpoint**: `docker compose up --build` brings up all three services healthy, `GET /api/v1/health` returns 200, frontend loads the empty/loading shell. Foundation ready — user stories can now begin.

---

## Phase 3: User Story 1 - Capture and See My Todos (Priority: P1) 🎯 MVP

**Goal**: A user can open the app, see an explicit empty state, create a new todo with a short description, see it appear instantly, and have it persist across page refreshes.

**Independent Test**: With a clean DB, open the app → empty state is visible. Type `Buy milk` and submit → todo appears without a visible reload. Refresh → `Buy milk` is still there. Submit empty/whitespace → rejected with a clear message. (Covers acceptance scenarios 1–4 in `spec.md` §User Story 1.)

### Tests for User Story 1 ⚠️ (write first, ensure they FAIL before T025–T028)

- [ ] T024 [P] [US1] Author `apps/backend/test/todos.routes.test.ts` with contract tests for `GET /api/v1/todos` (empty list returns `200 []`; with seeded rows returns ordered list) and `POST /api/v1/todos` (happy path returns `201` with `Location` header matching `/api/v1/todos/<uuid>` and a body conforming to `Todo`; empty/whitespace description → `400 VALIDATION_ERROR` with `details.field = "description"`; >500 chars → `400 VALIDATION_ERROR`) using `fastify.inject()`

### Implementation for User Story 1

- [ ] T025 [US1] Add `CreateTodoRequest` (description only at this phase) to `apps/backend/src/todos/schemas.ts` with `additionalProperties: false`, `minLength: 1`, `maxLength: 500` — mirrors `CreateTodoRequest` in the OpenAPI contract minus `dueDate` (added in US4)
- [ ] T026 [US1] Implement `list()` and `create({ description })` in `apps/backend/src/todos/repository.ts`: `SELECT ... ORDER BY created_at DESC, id DESC` and parameterized `INSERT INTO todos (description) VALUES ($1) RETURNING *` (server fills `id`, `created_at`, defaults `completed=false`, `due_date=NULL`); trim description server-side before insert and re-validate length to back up Ajv per `data-model.md` §Validation Rules
- [ ] T027 [US1] Implement `GET /api/v1/todos` and `POST /api/v1/todos` handlers in `apps/backend/src/todos/routes.ts` using the schemas from T014 + T025 and the repo from T026; on create, set `Location: /api/v1/todos/<id>` header and return 201 with the created `Todo`
- [ ] T028 [P] [US1] Extend `apps/frontend/src/api/todos.ts` with `list(): Promise<Todo[]>` and `create({ description }): Promise<Todo>` wrappers using the T017 `request` helper
- [ ] T029 [P] [US1] Author `apps/frontend/src/components/TodoItem.tsx` rendering `description` + `createdAt` (no complete/delete/due-date controls yet; those land in their story phases)
- [ ] T030 [P] [US1] Author `apps/frontend/src/components/TodoList.tsx` rendering a `Todo[]` via `TodoItem`
- [ ] T031 [P] [US1] Author `apps/frontend/src/components/TodoInput.tsx` with a controlled text field + submit button; disables submit when the trimmed value is empty; enforces a 500-char cap client-side with a user-facing message per FR-016
- [ ] T032 [US1] Extend `apps/frontend/src/hooks/useTodos.ts` with `list()` (invoked on mount and from `refetch`) and `create(description)` implementing optimistic add (synthetic temp id + server `created_at` placeholder) with rollback on non-2xx per FR-010 / FR-014 / SC-003
- [ ] T033 [US1] Wire `TodoList` + `TodoInput` into `apps/frontend/src/App.tsx` so the `ready` branch renders them and the `EmptyState` branch renders when the list is empty
- [ ] T034 [P] [US1] Author `apps/frontend/test/useTodos.test.ts` covering initial load (empty + populated via mocked fetch), optimistic create success (temp id swapped for server id), and optimistic create rollback on 500 (list returns to pre-action state + error surfaced)

**Checkpoint**: Story 1 is fully functional. Running `docker compose up --build` lets a user capture and see todos end-to-end; refresh preserves them; empty/loading/error states are all reachable. This is the shippable MVP.

---

## Phase 4: User Story 2 - Mark Todos Complete and Active (Priority: P2)

**Goal**: A user can toggle any todo between active and completed; the visual style changes; the state persists across sessions.

**Independent Test**: With one todo in the list, click the completion control → it renders in a visibly distinct style (strikethrough/muted). Toggle again → returns to active. Refresh → persisted state matches. (Covers `spec.md` §User Story 2 scenarios 1–3.)

### Tests for User Story 2 ⚠️

- [ ] T035 [P] [US2] Extend `apps/backend/test/todos.routes.test.ts` with `PATCH /api/v1/todos/:id` cases: toggling `completed` to `true` returns `200` with updated `Todo`; toggling back to `false` returns `200`; unknown id → `404 NOT_FOUND`; empty body `{}` → `400 VALIDATION_ERROR` (minProperties violation)

### Implementation for User Story 2

- [ ] T036 [US2] Add `UpdateTodoRequest` to `apps/backend/src/todos/schemas.ts` with `additionalProperties: false`, `minProperties: 1`, and `properties: { completed: { type: 'boolean' } }` — this is the v1.0 shape; `dueDate` is added by US4
- [ ] T037 [US2] Implement `update(id, patch)` in `apps/backend/src/todos/repository.ts` building a dynamic parameterized SET clause from the present fields in `patch`; throw `AppError(NOT_FOUND)` when `rowCount === 0`; return the updated `Todo` via `rowToTodo`
- [ ] T038 [US2] Implement `PATCH /api/v1/todos/:id` in `apps/backend/src/todos/routes.ts` using the T036 schema + T037 repo method; return `200` with the updated `Todo`
- [ ] T039 [P] [US2] Update `apps/frontend/src/components/TodoItem.tsx` to render an accessible completion toggle (checkbox with associated label) and apply the "completed" visual style (strikethrough + muted color in `styles.css`) when `completed === true` per FR-008
- [ ] T040 [P] [US2] Add `toggle(id, completed): Promise<Todo>` to `apps/frontend/src/api/todos.ts` issuing `PATCH /api/v1/todos/:id` with `{ completed }`
- [ ] T041 [US2] Add `toggleComplete(id)` to `apps/frontend/src/hooks/useTodos.ts` performing an optimistic flip of the `completed` field + rollback on non-2xx per FR-014
- [ ] T042 [US2] Extend `apps/frontend/test/useTodos.test.ts` with an optimistic-toggle success case and an optimistic-toggle rollback case (server returns 500)

**Checkpoint**: Stories 1 and 2 are both independently functional. Users can capture todos, mark them done, and undo — with persistence and optimistic UI.

---

## Phase 5: User Story 4 - Schedule a Todo for a Specific Date (Priority: P2)

**Goal**: On create or edit, a user can optionally assign a calendar due date; the date is displayed on the todo; the date can be changed or cleared; invalid dates are rejected; past dates are accepted without any "overdue" styling; persistence works like every other field.

**Independent Test**: Add a new todo and pick a date → todo appears with the date shown. Refresh → date persists. Edit the todo, change the date → displayed date updates instantly. Clear the date → date disappears and persists. Try `2026-02-30` → rejected with a clear message; no todo is created. Set `2024-01-01` → accepted silently. (Covers `spec.md` §User Story 4 scenarios 1–6.)

### Tests for User Story 4 ⚠️

- [ ] T043 [P] [US4] Extend `apps/backend/test/todos.routes.test.ts` with due-date cases: `POST` with `dueDate: "2026-04-30"` returns `201` with `dueDate` echoed; `POST` with `dueDate: null` returns `201` with `dueDate: null`; `POST` with malformed `dueDate` (e.g. `"2026/04/30"`) → `400 VALIDATION_ERROR` + `details.field = "dueDate"`; `POST` with non-existent day `"2026-02-30"` → `400 VALIDATION_ERROR` + `details.field = "dueDate"`; `PATCH` setting a new `dueDate` returns `200`; `PATCH` with `dueDate: null` clears the field (subsequent `GET` shows `dueDate: null`)

### Implementation for User Story 4

- [ ] T044 [US4] Extend `apps/backend/src/todos/schemas.ts`: add optional nullable `dueDate` (`pattern: ^\\d{4}-\\d{2}-\\d{2}$`) to `CreateTodoRequest` and `UpdateTodoRequest`, exactly matching `specs/001-todo-app-mvp/contracts/openapi.yaml` — `UpdateTodoRequest` keeps `additionalProperties: false` and `minProperties: 1`
- [ ] T045 [US4] Extend `create({ description, dueDate? })` and `update(id, { completed?, dueDate? })` in `apps/backend/src/todos/repository.ts` to persist `due_date`; catch Postgres date-parse errors (`SQLSTATE 22007` / `22008`) and map them to `AppError(VALIDATION_ERROR, { field: 'dueDate' })` per `data-model.md` §Validation Rules FR-024
- [ ] T046 [US4] Extend `POST` and `PATCH` handlers in `apps/backend/src/todos/routes.ts` to accept and round-trip `dueDate` (string `YYYY-MM-DD` or `null`); rely on T008's `pg` date parser so responses always emit the plain date string
- [ ] T047 [P] [US4] Author `apps/frontend/src/components/DueDateField.tsx` — a thin wrapper around `<input type="date">` with a "clear" button; props `{ value: string | null, onChange: (value: string | null) => void, id, label }`; native input handles accessibility + locale per `research.md` §13
- [ ] T048 [US4] Update `apps/frontend/src/components/TodoInput.tsx` to embed `DueDateField` so a due date can be set at creation time; pass the selected date (or `null`) into `useTodos.create`
- [ ] T049 [US4] Update `apps/frontend/src/components/TodoItem.tsx` to render the `dueDate` (e.g. via `new Date(dueDate).toLocaleDateString()` or `Intl.DateTimeFormat`) when set and render no date element when `null` per FR-023; add an inline edit affordance that opens a `DueDateField` for change/clear
- [ ] T050 [P] [US4] Extend `apps/frontend/src/api/todos.ts`: extend `create` to accept `{ description, dueDate?: string | null }`, and add `setDueDate(id, dueDate: string | null)` issuing `PATCH /api/v1/todos/:id` with `{ dueDate }`
- [ ] T051 [US4] Extend `apps/frontend/src/hooks/useTodos.ts`: extend `create` to forward optional `dueDate`, add `setDueDate(id, dueDate: string | null)` with optimistic update + rollback on non-2xx per FR-014; surface `VALIDATION_ERROR` messages (malformed / non-existent day) via the existing error channel so the UI can inform the user per FR-024
- [ ] T052 [US4] Extend `apps/frontend/test/useTodos.test.ts` with (a) create-with-dueDate happy path, (b) setDueDate optimistic success, (c) setDueDate clear-to-null optimistic success, (d) setDueDate rollback on `400 VALIDATION_ERROR` (invalid calendar day), and (e) create rollback when the server rejects an invalid dueDate

**Checkpoint**: Stories 1, 2, and 4 are independently functional. A user can capture todos, complete them, and schedule them on the calendar — with full persistence and rollback semantics.

---

## Phase 6: User Story 3 - Remove Todos I No Longer Need (Priority: P3)

**Goal**: A user can delete any todo; it disappears instantly and stays gone after a refresh; when the last todo is deleted, the empty state reappears.

**Independent Test**: With at least one todo, click delete → todo disappears immediately. Refresh → still gone. Delete the last todo → empty state returns. (Covers `spec.md` §User Story 3 scenarios 1–2.)

### Tests for User Story 3 ⚠️

- [ ] T053 [P] [US3] Extend `apps/backend/test/todos.routes.test.ts` with `DELETE /api/v1/todos/:id` cases: existing id → `204` with no body; subsequent `GET` returns the list without it; unknown id → `404 NOT_FOUND`

### Implementation for User Story 3

- [ ] T054 [US3] Implement `remove(id)` in `apps/backend/src/todos/repository.ts` with parameterized `DELETE FROM todos WHERE id = $1` and throw `AppError(NOT_FOUND)` when `rowCount === 0` per FR-009 / FR-017
- [ ] T055 [US3] Implement `DELETE /api/v1/todos/:id` in `apps/backend/src/todos/routes.ts` returning `204` (no body)
- [ ] T056 [P] [US3] Update `apps/frontend/src/components/TodoItem.tsx` to add an accessible delete control (button with `aria-label`); no confirmation dialog per `spec.md` §Assumptions
- [ ] T057 [P] [US3] Add `remove(id): Promise<void>` to `apps/frontend/src/api/todos.ts` issuing `DELETE /api/v1/todos/:id`
- [ ] T058 [US3] Add `remove(id)` to `apps/frontend/src/hooks/useTodos.ts` performing optimistic removal + rollback on non-2xx per FR-014; when the optimistic list becomes empty, the `ready` branch in `App.tsx` automatically falls through to `EmptyState` per Story 3 scenario 2
- [ ] T059 [US3] Extend `apps/frontend/test/useTodos.test.ts` with (a) optimistic-delete success (list shrinks; on-last-delete the list is empty so App renders EmptyState), and (b) optimistic-delete rollback on 500 (deleted todo reappears + error surfaced)

**Checkpoint**: All four user stories are independently functional. The v1 feature set from `spec.md` is fully delivered.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Tighten user-facing quality bars that span every story — responsiveness, accessibility, concurrent-action correctness, docs, and an end-to-end quickstart walkthrough. None of these add new capability; they harden existing ones.

- [ ] T060 [P] Write `README.md` at repo root with the one-command start (`docker compose up --build`) and a link to `specs/001-todo-app-mvp/quickstart.md` for the full developer guide
- [ ] T061 [P] Finalize responsive styles in `apps/frontend/src/styles.css` so the UI is fully operable from 320px → 1920px with no horizontal scroll and all controls reachable per FR-015 / SC-005
- [ ] T062 [P] Accessibility pass across `apps/frontend/src/components/TodoItem.tsx`, `TodoInput.tsx`, `DueDateField.tsx`, `EmptyState.tsx`, `LoadingState.tsx`, `ErrorState.tsx`: labels, roles, keyboard navigation, focus management — baseline WCAG 2.1 AA per `spec.md` §Assumptions
- [ ] T063 Harden concurrent-action correctness in `apps/frontend/src/hooks/useTodos.ts`: rapid repeated toggles / deletes on the same todo resolve to a single consistent end state (delete wins over in-flight toggle) per `spec.md` §Edge Cases ("Concurrent delete and complete", "Rapid repeated clicks")
- [ ] T064 [P] Add a regression test `apps/frontend/test/useTodos.test.ts` (new case) for the concurrent-action scenario from T063: fire `toggleComplete` and `remove` back-to-back on the same id, assert the final state is "removed" with no error
- [ ] T065 [P] Verify optimistic-rollback error surfaces are user-actionable (retry affordance on `ErrorState`, inline messages for create / toggle / setDueDate / remove) across all flows per FR-013 / SC-006
- [ ] T066 Run `docker compose up --build` and walk through every step of `specs/001-todo-app-mvp/quickstart.md` §Verifying the App Against the Spec (all four user stories + cross-cutting checks: loading, error, rollback, responsive); log any gaps and fix before closing the phase
- [ ] T067 [P] Run `npm test` in both `apps/backend` and `apps/frontend` and confirm all Vitest suites pass

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories
- **US1 (Phase 3)**: Depends on Phase 2 — MVP, ship-on-its-own candidate
- **US2 (Phase 4)**: Depends on Phase 2 — does NOT depend on US1 behaviorally (it re-uses the same foundational schemas.ts, repository.ts, routes.ts, useTodos.ts, and TodoItem.tsx), but US1 must exist for there to be a todo to toggle. In a single-developer timeline, US1 should complete before US2 starts.
- **US4 (Phase 5)**: Depends on Phase 2 — behaviorally independent of US1/US2/US3 (US4 extends create + adds `setDueDate`). Schema- and file-wise, US4 extends `schemas.ts` (adds `dueDate` to Create/Update requests), `repository.ts` (extends `create`/`update`), `routes.ts` (extends POST/PATCH handlers), `TodoItem.tsx` (adds date display), `TodoInput.tsx` (embeds DueDateField), `api/todos.ts`, and `useTodos.ts`. Serialize US4 after US2 to avoid merge conflicts in these shared files.
- **US3 (Phase 6)**: Depends on Phase 2 — independent from US1/US2/US4 in behavior; its file-level touches (`repository.ts.remove`, `routes.ts DELETE`, `api/todos.ts.remove`, `useTodos.ts.remove`, `TodoItem.tsx` delete button) are append-only and merge cleanly after any of the earlier US phases.
- **Polish (Phase 7)**: Depends on all user stories that are scheduled for this release.

### User Story Dependencies (recap)

- **US1 (P1)** — No dependencies on other stories. Can ship as MVP.
- **US2 (P2)** — Behaviorally independent. Recommended after US1 so there is a todo to toggle.
- **US4 (P2)** — Behaviorally independent. Recommended after US2 to avoid conflicts in `schemas.ts` (`UpdateTodoRequest`) and `TodoItem.tsx`.
- **US3 (P3)** — Behaviorally independent. Recommended last because it is the lowest priority.

### Within Each User Story

- Tests FIRST (verify they FAIL), then repository, then routes, then API client, then hook, then components, then `App.tsx` wiring.
- Models/schemas before services; services before endpoints; endpoints before frontend consumption.
- Story must be independently testable at its checkpoint.

### Parallel Opportunities

- All Setup tasks marked [P] (T002–T005) can run in parallel.
- Within Foundational: T007/T008/T009, T013, T017/T018/T019, T021/T022 are all [P] across distinct files.
- Within each US phase, tasks marked [P] (schemas vs. components vs. api client vs. tests) touch distinct files and can run in parallel.
- Across stories: with multiple developers, US2 / US4 / US3 can be worked in parallel once Foundational is done; they only touch shared files in append-only ways.

---

## Parallel Example: User Story 1

```bash
# Tests first — can run in parallel with one another but must be in place before T025–T033
Task: "Author apps/backend/test/todos.routes.test.ts for GET + POST /todos (T024)"

# Frontend components — distinct files, run in parallel
Task: "Author apps/frontend/src/components/TodoItem.tsx (T029)"
Task: "Author apps/frontend/src/components/TodoList.tsx (T030)"
Task: "Author apps/frontend/src/components/TodoInput.tsx (T031)"
Task: "Extend apps/frontend/src/api/todos.ts with list + create (T028)"

# Frontend hook + wiring — serialize because they consume the components/api
Task: "Extend useTodos.ts with list + create (T032)"
Task: "Wire TodoList + TodoInput into App.tsx (T033)"
Task: "Author apps/frontend/test/useTodos.test.ts (T034)"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Complete Phase 1 (Setup).
2. Complete Phase 2 (Foundational) — `docker compose up` passes `GET /api/v1/health`.
3. Complete Phase 3 (US1).
4. **STOP and VALIDATE**: Walk Story 1's acceptance scenarios from `spec.md` + `quickstart.md` §Story 1.
5. Deploy / demo as MVP. Stories 2/3/4 are strictly additive from here.

### Incremental Delivery

1. MVP (Setup + Foundational + US1).
2. Add US2 → re-validate Story 2 scenarios → demo.
3. Add US4 → re-validate Story 4 scenarios → demo.
4. Add US3 → re-validate Story 3 scenarios → demo.
5. Run Phase 7 (Polish) → final demo + `quickstart.md` end-to-end walkthrough.

Each step leaves previous stories working.

### Parallel Team Strategy

With multiple developers:

1. Everyone completes Setup + Foundational together.
2. Once Foundational lands:
   - Dev A: US1
   - Dev B: US2 (files are disjoint except `schemas.ts` + `TodoItem.tsx`; coordinate short merges)
   - Dev C: US4 (extends the same files as US2 — prefer serializing after US2, or split into backend-first / frontend-second to reduce overlap)
   - Dev D: US3 (append-only touches in shared files)
3. Polish tasks fan out after all stories are in.

---

## Notes

- `[P]` = different files, no dependencies — safe to parallelize.
- `[Story]` label maps every US-phase task to its user story for traceability.
- Tests within a US phase must be written first and observed failing before implementation.
- Commit after each logical task or group (auto-commit hook is optional but enabled in `.specify/extensions.yml`).
- The foundational schema (T006) includes `due_date` from day one because the DB schema is shared across stories; US1–US3 simply ignore the field until US4 exposes it. This avoids a mid-release migration and keeps the OpenAPI `Todo` response (`dueDate` always present, `null` when unset) honest from the first deploy.
- No cross-story behavioral dependencies exist: each US can be verified in isolation via its Independent Test.

---

## Extension Hooks

**Optional Hook**: git
Command: `/speckit.git.commit`
Description: Auto-commit after task generation

Prompt: Commit task changes?
To execute: `/speckit.git.commit`
