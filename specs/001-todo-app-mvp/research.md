# Phase 0 Research: Todo App MVP

**Feature**: 001-todo-app-mvp
**Date**: 2026-04-21

This document resolves all open technical choices implied by the user
input ("monorepo, dockerized, Vite+React, Fastify, PostgreSQL") and the
spec's assumptions. There were no `NEEDS CLARIFICATION` markers left in
plan.md, but each decision below is recorded with rationale and the
alternatives that were considered and rejected, per constitution
Principle I (every dependency must be justified).

## 1. Monorepo layout

- **Decision**: npm workspaces with two apps under `apps/`:
  `apps/frontend` (Vite+React) and `apps/backend` (Fastify). The root
  `package.json` defines `workspaces: ["apps/*"]` and a few
  orchestration scripts (`dev`, `build`, `test`, `docker:up`).
- **Rationale**:
  - Native to Node, zero extra tooling (no Turborepo, Nx, or pnpm).
    Satisfies constitution I (YAGNI) since we have exactly two apps.
  - Keeps a single lockfile for reproducible Docker builds.
  - Clear boundary: `apps/frontend` has no code-level dependency on
    `apps/backend` — they only share the HTTP contract in
    `contracts/openapi.yaml`.
- **Alternatives considered**:
  - *Turborepo / Nx*: Overkill for two apps; adds config, caching, and
    learning overhead with no current payoff.
  - *pnpm workspaces*: Better for large monorepos but introduces an
    additional package manager requirement for developers and Docker
    images. Not worth the trade at this scale.
  - *Two independent repos*: Rejected — the frontend and backend ship
    together in v1 and the shared OpenAPI contract is easier to keep in
    lockstep within one repo.

## 2. Backend framework: Fastify

- **Decision**: Fastify 4 with TypeScript, using Fastify's built-in JSON
  Schema (backed by Ajv) for request/response validation and
  serialization.
- **Rationale**:
  - User-specified stack.
  - Fastify's JSON Schema is built-in and removes the need for a
    separate validator (e.g., Zod + a bridge plugin). Fewer
    dependencies (Principle I).
  - Serialization via `response` schema also enforces the output
    contract — directly supports constitution Principle III
    (contract-first, stable API).
- **Alternatives considered**:
  - *Express*: Rejected — user explicitly chose Fastify, and Fastify's
    schema-first ergonomics align better with Principle III.
  - *Zod + `fastify-type-provider-zod`*: Nice ergonomics but adds two
    dependencies we don't need for a 4-endpoint API.

## 3. PostgreSQL client

- **Decision**: `pg` (node-postgres) with a single shared `Pool`. No
  ORM, no query builder.
- **Rationale**:
  - v1 has exactly one table (`todos`) and ~4 queries. An ORM would be
    strictly overhead (Principle I).
  - Hand-written parameterized SQL is the clearest and safest option
    at this scale and makes the forward-compatibility story (adding
    `user_id`) a trivial SQL change rather than a schema-migration
    dance.
- **Alternatives considered**:
  - *Prisma*: Powerful but pulls in a generator, a client, and a
    migration tool. Overkill and slows the Docker image.
  - *Drizzle / Knex*: Still unnecessary for one table.

## 4. Schema bootstrap & migrations

- **Decision**: A single `apps/backend/src/db/init.sql` is executed on
  backend startup via a tiny idempotent bootstrap
  (`CREATE TABLE IF NOT EXISTS ...`). No migration framework in v1.
- **Rationale**:
  - Only one table, no schema history to manage yet. YAGNI.
  - Idempotent `CREATE TABLE IF NOT EXISTS` is safe across restarts
    and across fresh volumes.
  - Forward compatibility: when we do need migrations (e.g., to add
    `user_id`), swap in `node-pg-migrate` — the decision is localized
    to `db/` and doesn't leak into the API layer.
- **Alternatives considered**:
  - *`node-pg-migrate` from day one*: Ceremony-heavy for one table.
  - *Running `init.sql` as a Postgres container init script
    (`/docker-entrypoint-initdb.d`)*: Only runs on first volume init,
    which is fragile for developers who recreate the backend container
    but keep the volume. Running it from the backend on startup is
    more robust.

## 5. Frontend toolchain: Vite + React + TypeScript

- **Decision**: Vite 5, React 18, TypeScript. No React Router (single
  screen), no Redux/Zustand (React's `useState` + a `useTodos` hook is
  enough), no CSS framework (plain CSS with a small responsive
  stylesheet).
- **Rationale**:
  - User-specified stack for Vite+React.
  - Spec has exactly one screen (the todo list). Adding a router or a
    state library is speculative flexibility (Principle I).
  - Plain CSS with a few breakpoints is trivially enough to satisfy
    FR-015 / SC-005 (320px → desktop).
- **Alternatives considered**:
  - *Next.js*: SSR not needed; the spec is a client-rendered SPA
    talking to a separate API.
  - *Tailwind*: Nice but an extra build-time dependency. For a single
    screen the CSS is small enough that plain CSS wins on simplicity.
  - *React Query / SWR*: Valuable at scale, but a single `useTodos`
    hook with optimistic updates + rollback is ~50 lines and makes
    FR-014 behavior explicit and testable. Principle I wins here.

## 6. Optimistic updates & rollback

- **Decision**: `useTodos` hook owns the list state. On create /
  toggle / delete:
  1. Apply the change to local state immediately (optimistic).
  2. Fire the API request.
  3. On non-2xx or network error, revert to the pre-action snapshot
     and surface an error message via `ErrorState`.
- **Rationale**: Directly implements FR-010 (no visible reload),
  FR-014 (rollback), and SC-003 (sub-200ms perceived update). Also
  satisfies constitution II.
- **Alternatives considered**:
  - *No optimistic updates (wait for server)*: Simpler code, but fails
    SC-003 on realistic round-trips and violates Principle II.

## 7. API shape & versioning

- **Decision**: `/api/v1/todos` with the four operations:
  - `GET  /api/v1/todos`
  - `POST /api/v1/todos`
  - `PATCH /api/v1/todos/:id`   (partial update — `completed` in v1)
  - `DELETE /api/v1/todos/:id`
  Plus `GET /api/v1/health` for container health checks.
- **Rationale**:
  - `v1` prefix satisfies constitution III (versioned path) and
    FR-018 ("versioned set of operations").
  - `PATCH` with a partial body is the right verb for toggling a
    single field and leaves room for future fields without breaking
    the client (FR-019).
- **Alternatives considered**:
  - *`PUT` for toggle*: Rejected — `PUT` semantically replaces the
    resource, which would force the client to send the full body and
    lock the payload shape against future fields.
  - *Dedicated `/complete` / `/uncomplete` endpoints*: Adds
    endpoints without adding expressiveness and makes future fields
    awkward. Rejected.

## 8. Error response shape

- **Decision**: A single JSON shape for all non-2xx responses:

  ```json
  { "error": { "code": "VALIDATION_ERROR", "message": "human readable", "details": { "field": "description" } } }
  ```

  with `code` drawn from a small enum
  (`VALIDATION_ERROR`, `NOT_FOUND`, `INTERNAL_ERROR`).
- **Rationale**:
  - One shape means the frontend has exactly one error parser
    (Principle V, clarity).
  - `code` is machine-readable (FR-013, constitution Technical
    Standards: Error handling).
  - `details` is optional and lets validation errors point at the
    offending field without inventing a second schema.
- **Alternatives considered**:
  - *RFC 7807 `application/problem+json`*: Great standard but adds
    surface area (`type`, `title`, `instance`) we don't need at this
    scale. Can be adopted later without breaking clients if we keep
    the same top-level `error` envelope.

## 9. CORS policy

- **Decision**: `@fastify/cors` configured to allow the frontend origin
  from an env var (`CORS_ORIGIN`, default `http://localhost:5173` for
  dev). In the Docker Compose setup, the frontend nginx reverse-proxies
  `/api` to the backend so CORS is not exercised in production-like
  runs, but it's left configured to support `npm run dev` without
  Docker.
- **Rationale**: Developer-mode (Vite dev server on :5173 → backend on
  :3000) needs CORS. Dockerized mode (nginx proxy) doesn't, so CORS is
  a safety net only.
- **Alternatives considered**: Always-proxy via nginx even in dev —
  rejected; it would slow the feedback loop for frontend changes.

## 10. Docker image strategy

- **Decision**:
  - **db**: Official `postgres:16-alpine`, persistent named volume
    `pgdata`, env via `.env`, healthcheck with `pg_isready`.
  - **backend**: Multi-stage Node 20 Alpine build. Stage 1 installs
    all deps and runs `tsc`. Stage 2 copies `dist/` + production
    deps, runs as non-root `node` user, exposes `:3000`.
  - **frontend**: Multi-stage — Node 20 Alpine build (`npm run build`
    → `dist/`), then `nginx:alpine` serves `dist/` on `:80` with an
    SPA fallback and `/api` proxy to `backend:3000`.
- **Rationale**:
  - Alpine keeps images small and startup fast.
  - Multi-stage ensures production images don't ship dev deps,
    `.git`, tests, or TS sources.
  - nginx SPA fallback ensures a future client-side route still works
    on deep-link refresh without adding Node to the frontend runtime.
- **Alternatives considered**:
  - *Frontend served by Vite preview*: Fine for dev, unnecessary
    process and memory overhead in prod.
  - *Single container for FE+BE*: Violates Principle V (separation of
    concerns) and complicates scaling.

## 11. Config & secrets

- **Decision**: A repo-root `.env.example` documents all env vars.
  Developers copy it to `.env`, which Compose reads automatically.
  - Backend reads: `DATABASE_URL`, `PORT`, `LOG_LEVEL`, `CORS_ORIGIN`.
  - Frontend build reads: `VITE_API_BASE_URL` (default `/api/v1` so it
    works with nginx proxy out of the box).
  - DB reads: `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`.
- **Rationale**: Single source of truth; no hardcoded secrets in
  `docker-compose.yml`; `.env` is gitignored.

## 12. Testing posture

- **Decision**: Vitest on both apps. Minimum coverage for v1 (in line
  with constitution "Testing posture"):
  - Backend: happy-path CRUD via `fastify.inject()` + a health test.
  - Frontend: `useTodos` optimistic-update + rollback behavior with a
    mocked fetch.
- **Rationale**: Vitest is the same tool on both sides — one mental
  model, one config style. `fastify.inject()` avoids spinning a real
  port in tests, keeping the suite fast and hermetic.
- **Alternatives considered**:
  - *Jest*: Works, but Vitest is lighter and already the default for
    Vite projects — unifying on it removes a tool.
  - *Playwright E2E*: Valuable, but out of scope for v1 per the
    constitution's "not mandated" testing posture. Can be added in a
    future phase without rewriting anything.

## 13. Due-date representation (constitution v1.1.0, FR-020–FR-025)

- **Decision**:
  - **Semantics**: A todo has an **optional calendar date** (no time,
    no timezone). Null / absent = "no due date".
  - **DB type**: PostgreSQL `date` column, nullable. This is a pure
    calendar date — it does not move when the server or user crosses
    a timezone. No time-of-day is storable by construction, which
    prevents "accidental datetime" drift.
  - **Wire format**: ISO 8601 date-only string `YYYY-MM-DD` (e.g.,
    `"2026-04-30"`) or JSON `null`.
  - **Validation**: Both the Fastify JSON schema (regex
    `^\d{4}-\d{2}-\d{2}$` on wire) AND the DB `date` type's native
    parsing reject malformed values and non-existent calendar days
    (e.g., `2026-02-30`). The DB is the final authority — if either
    check fails we return `400 VALIDATION_ERROR` with
    `details.field = "dueDate"`.
  - **Past dates**: Allowed, no warning (FR-025). No "overdue"
    styling in v1.
  - **Clearing**: `PATCH /api/v1/todos/:id` with `{ "dueDate": null }`
    clears the field. Omitting the key leaves the current value
    unchanged.
  - **UPDATE semantics**: `UpdateTodoRequest` now accepts any subset
    of `{ completed, dueDate }`. `additionalProperties: false` and
    `minProperties: 1` — at least one field must be present, no
    unknown fields permitted.
  - **Frontend input**: Native HTML `<input type="date">`. No
    date-picker library. The native control already produces
    `YYYY-MM-DD` strings, handles invalid input per platform, and is
    accessible and localized by the browser.
- **Rationale**:
  - `date` (not `timestamptz`) is the simplest representation that
    matches the product semantics ("scheduled for April 30", not
    "scheduled for 2026-04-30T00:00:00Z"). It eliminates an entire
    class of timezone bugs.
  - Native `<input type="date">` respects Principle I: zero new
    runtime deps, zero bundle cost, browser-native accessibility.
  - An additive, nullable field on the API keeps the contract change
    non-breaking (Principle III).
  - Two independent validators (JSON schema regex + DB `date` type)
    give defense-in-depth per constitution IV.
- **Alternatives considered**:
  - *`timestamptz` "end of day local"*: Requires deciding a local
    timezone (per-user? server-local?), and introduces DST edge
    cases. Rejected — v1 is explicitly "calendar date only".
  - *ISO 8601 full datetime on the wire*: Forces the client to
    fabricate a time, which is exactly the ambiguity we want to
    avoid. Rejected.
  - *Storing as `text` in `YYYY-MM-DD`*: Rejected — the DB wouldn't
    enforce "real calendar day", so `2026-02-30` could be persisted.
  - *Third-party date library (Luxon / date-fns / dayjs) on the
    frontend*: Rejected per Principle I. We only render the date
    (backend can return a nicely formatted string if needed, or the
    frontend uses `Intl.DateTimeFormat`, which is built-in).
  - *Dedicated `PATCH /api/v1/todos/:id/due-date` endpoint*:
    Rejected — unnecessary route explosion; `PATCH` with a partial
    body already handles this cleanly.
  - *Sort/filter by due date in v1*: Rejected — YAGNI. Explicitly
    out-of-scope in FR-025 and the amended Assumptions.
  - *"Overdue" visual styling in v1*: Rejected — YAGNI. Easy to
    add later as a pure presentation tweak when needed.

## 14. Forward-compatibility hooks (Principle V + FR-019)

- **Decision**: The data model, API, and repository layer are shaped
  so that adding per-user ownership later is an additive change:
  - SQL: add a nullable `user_id uuid` column + an index; existing
    rows can stay `NULL` (treated as the legacy single-user data)
    until migrated.
  - API: add an auth middleware and scope queries by `user_id` in
    the repository. No route signatures change.
  - Frontend: add a login view and an auth header; the existing
    `api/todos.ts` wrappers already centralize the fetch call, so
    the header injection happens in exactly one place.
- **Rationale**: Satisfies constitution V and spec FR-019 without
  scaffolding unused code in v1 (Principle I).

---

**All open questions resolved.** No `NEEDS CLARIFICATION` markers
remain. Ready to proceed to Phase 1.
