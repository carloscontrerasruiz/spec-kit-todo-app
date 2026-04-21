# Implementation Plan: Todo App MVP

**Branch**: `001-todo-app-mvp` | **Date**: 2026-04-21 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-todo-app-mvp/spec.md`
**Constitution**: v1.1.0 (amended 2026-04-21 to admit an optional per-todo due date into v1 scope)

## Summary

Deliver the v1 Todo App as a single-user web application that supports
create, list, toggle-complete, delete, and (per the 2026-04-21 amendment)
optionally scheduling a calendar due date on personal todos, with durable
server-side storage and an instantly responsive UI. The implementation is
a **monorepo** with two deployable apps — a **Vite + React** frontend and
a **Fastify** backend — talking over a small versioned REST API, backed
by a **PostgreSQL** database. The entire stack runs via **Docker
Compose** so a developer can bring up the full app (`db` + `backend` +
`frontend`) with a single command, satisfying the constitution's
"runnable locally via a single documented command" requirement.

## Technical Context

**Language/Version**: TypeScript 5.x on Node.js 20 LTS (both frontend and backend)
**Primary Dependencies**:
  - Frontend: React 18, Vite 5, TypeScript, native `fetch`
  - Backend: Fastify 4, `@fastify/cors`, `pg` (node-postgres), TypeScript, `tsx` for dev
  - Schema validation: Fastify's built-in JSON Schema (via `ajv`) — no extra validator library
**Storage**: PostgreSQL 16 (official Docker image `postgres:16-alpine`), single `todos` table
**Testing**: Vitest on both apps (shared tool to keep dependency surface small); `supertest`-style in-process Fastify injection for API tests
**Target Platform**: Docker Compose on developer machines (macOS/Linux). Browser targets are the latest two versions of evergreen desktop + mobile browsers, per spec Assumptions.
**Project Type**: Web application (monorepo with `apps/frontend` + `apps/backend`)
**Performance Goals**:
  - API p95 < 50ms for all CRUD operations on a list up to a few hundred todos (budget derived from constitution: user-perceived sub-100ms interaction including network)
  - UI update after user action visible in < 200ms on normal broadband (SC-003) via optimistic updates with rollback
  - Initial list load complete in < 1s for up to several hundred todos (constitution performance budget)
**Constraints**:
  - No authentication in v1 (constitution I + spec Assumptions) but API shape MUST not preclude adding per-user ownership later (FR-019, constitution V)
  - Must work at viewports from 320px → 1920px (FR-015, SC-005)
  - All three UI states — empty, loading, error — must be reachable and user-meaningful (FR-011/012/013, constitution II)
  - Single `docker compose up` brings up the full app (constitution Technical Standards: Deployment)
**Scale/Scope**:
  - v1 is explicitly single-user, single-deployment. Design target: hundreds of todos, not thousands, not multi-tenant.
  - Codebase scope: ~2 apps, 1 table, ~4 endpoints, ~3–5 React screens/components.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | How this plan complies |
|-----------|--------|------------------------|
| I. Simplicity & Minimalism (YAGNI) | ✅ PASS | Stack is deliberately small: one DB (Postgres), one backend framework (Fastify), one frontend toolchain (Vite+React). No ORM, no auth, no migrations framework, no state-management library in v1 — plain `pg` + React's built-in state. **Due-date** addition (constitution v1.1.0) is a single nullable column + one native HTML input (`type="date"`) — no new runtime dependencies, no date library. v1 still has no overdue styling, no sorting/filtering by date, no recurrence, no reminders. |
| II. User-Centric Responsiveness | ✅ PASS | SPA architecture with optimistic updates and rollback on failure (FR-014, applies to date mutations too). All three UI states (empty/loading/error) are first-class screens. Responsive layout baked into UI-SPEC (320px → desktop). |
| III. Clear & Stable API Contracts | ✅ PASS | A versioned REST API under `/api/v1/todos` is defined contract-first in `contracts/openapi.yaml` before implementation. Error responses use a single structured shape. Adding `dueDate` is an **additive, non-breaking** change to the contract: an optional nullable field on `Todo`, `CreateTodoRequest`, and `UpdateTodoRequest`. Existing consumers that ignore it continue to work. |
| IV. Data Durability & Consistency | ✅ PASS | PostgreSQL with a persistent Docker volume (`pgdata`). All state-changing operations are committed server-side before the API returns success; client rolls back on non-2xx. Table enforces `NOT NULL` + length + default invariants. `due_date` uses native Postgres `date` type so calendar semantics (no TZ drift) are enforced by the DB, not the app. |
| V. Maintainability & Forward Compatibility | ✅ PASS | Clean separation: `apps/frontend` never talks to the DB; it only calls the backend HTTP API. Schema is shaped so a future `user_id` column can be added without breaking the API contract. Picking Postgres `date` (not `timestamptz`) today leaves a clean upgrade path to "due at a specific time" later — it's a localized migration in `db/` without changing route signatures. |

**Result**: No violations. Complexity Tracking section is intentionally empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-todo-app-mvp/
├── plan.md                 # This file (/speckit.plan output)
├── spec.md                 # Feature specification
├── research.md             # Phase 0 output
├── data-model.md           # Phase 1 output
├── quickstart.md           # Phase 1 output
├── contracts/
│   └── openapi.yaml        # Phase 1 output — REST contract for /api/v1/todos
└── checklists/
    └── requirements.md     # Already produced by /speckit.specify
```

### Source Code (repository root)

```text
# Monorepo root
package.json                # npm workspaces root, shared scripts
tsconfig.base.json          # Shared TS compiler options
docker-compose.yml          # db + backend + frontend services
.env.example                # Documented env vars (DATABASE_URL, PORT, VITE_API_BASE_URL)
.dockerignore
README.md                   # Points to quickstart.md

apps/
├── backend/                # Fastify + TypeScript API
│   ├── src/
│   │   ├── server.ts              # Fastify bootstrap (plugins, CORS, routes, error handler)
│   │   ├── config.ts              # Env parsing (DATABASE_URL, PORT, LOG_LEVEL)
│   │   ├── db/
│   │   │   ├── pool.ts            # pg Pool singleton
│   │   │   └── init.sql           # Schema bootstrap (applied on startup if table missing)
│   │   ├── todos/
│   │   │   ├── routes.ts          # GET/POST/PATCH/DELETE /api/v1/todos
│   │   │   ├── schemas.ts         # Fastify JSON schemas (request/response/error)
│   │   │   └── repository.ts      # SQL queries against the todos table
│   │   └── errors.ts              # Structured error shape + mapping
│   ├── test/
│   │   ├── todos.routes.test.ts   # Happy-path CRUD via Fastify .inject()
│   │   └── health.test.ts
│   ├── Dockerfile                 # Multi-stage: build → minimal runtime
│   ├── package.json
│   └── tsconfig.json
│
└── frontend/               # Vite + React + TypeScript SPA
    ├── src/
    │   ├── main.tsx               # React entry
    │   ├── App.tsx                # Top-level layout + states (empty/loading/error)
    │   ├── api/
    │   │   └── todos.ts           # Typed wrappers over /api/v1/todos
    │   ├── components/
    │   │   ├── TodoList.tsx
    │   │   ├── TodoItem.tsx          # renders description + optional due date
    │   │   ├── TodoInput.tsx         # description input + optional <input type="date">
    │   │   ├── DueDateField.tsx      # reusable date picker (native input type=date), shared by create + edit
    │   │   ├── EmptyState.tsx
    │   │   ├── LoadingState.tsx
    │   │   └── ErrorState.tsx
    │   ├── hooks/
    │   │   └── useTodos.ts        # Fetch + optimistic mutations + rollback
    │   └── styles.css             # Responsive styles (320px → desktop)
    ├── index.html
    ├── test/
    │   └── useTodos.test.ts       # Optimistic update + rollback behavior
    ├── Dockerfile                 # Multi-stage: build → nginx:alpine static serve
    ├── nginx.conf                 # SPA fallback + proxy /api → backend service
    ├── vite.config.ts
    ├── package.json
    └── tsconfig.json
```

**Structure Decision**: Monorepo using npm workspaces with `apps/frontend`
and `apps/backend` as the only two apps. Docker Compose at the repo root
orchestrates three services: `db` (postgres:16-alpine), `backend`
(Fastify), and `frontend` (nginx serving the Vite build, with `/api`
reverse-proxied to `backend`). This shape satisfies Principle V
(separation of layers), Principle I (only two apps, no speculative
packages), and the constitution's "runnable locally via a single
documented command" standard (`docker compose up`).

## Complexity Tracking

> No Constitution violations. This section intentionally left empty.
