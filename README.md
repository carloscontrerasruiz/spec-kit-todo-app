# Todo App MVP

A single-user todo web app delivered as a monorepo: a **Fastify + TypeScript**
backend, a **Vite + React + TypeScript** frontend, and a **PostgreSQL 16**
database, all orchestrated via **Docker Compose**.

> **Status**: v1 feature-complete (user stories US1–US4 + polish). See the
> [feature spec](./specs/001-todo-app-mvp/spec.md) for acceptance scenarios and
> [`tasks.md`](./specs/001-todo-app-mvp/tasks.md) for the full implementation
> timeline.

## What you can do

- **Capture** a todo with a short description (up to 500 characters).
- **Schedule** an optional calendar due date (`YYYY-MM-DD`).
- **Complete / re-activate** any todo with a single click.
- **Remove** todos you no longer need.
- **Persist** everything in Postgres — your list survives restarts and refreshes.
- **Work anywhere** — responsive from 320px phones to 1920px desktops.

All state-changing actions are **optimistic with server-side rollback**, so the
UI always matches what is actually persisted (per [FR-014](./specs/001-todo-app-mvp/spec.md)).

## Prerequisites

- **Docker Desktop** (or Docker Engine) with Compose v2 — for the one-command
  path.
- **Node.js 20 LTS** and **npm 10+** — only needed if you run the apps locally
  outside Docker (see [Hybrid dev loop](#hybrid-dev-loop)).
- **Git**.

## One-command start

```bash
cp .env.example .env
docker compose up --build
```

Then open <http://localhost:8080>. Stop with `Ctrl+C`, or remove everything
(including the `pgdata` volume) with `npm run docker:down:volumes`.

### Service map

| Service  | Host port | Purpose                                       |
| -------- | --------- | --------------------------------------------- |
| db       | 5432      | PostgreSQL 16, persistent volume `pgdata`     |
| backend  | 3000      | Fastify API at `/api/v1/*`                    |
| frontend | 8080      | Nginx-served SPA; proxies `/api/*` to backend |

## Hybrid dev loop

For tight frontend iteration, run the DB + backend in Docker and Vite on your
host:

```bash
npm install          # first time only
npm run dev          # starts db in Docker, then backend + Vite in parallel
```

Vite serves the SPA on <http://localhost:5173> and proxies `/api` to the
backend container's host port (`3000`). Stop the DB with `npm run dev:db:down`.

## Testing

Vitest runs in both workspaces:

```bash
npm test             # fans out to apps/backend + apps/frontend
```

Backend tests use Fastify's in-process `inject()` against the real route
handlers; frontend tests exercise the hooks end-to-end through a mocked
`fetch`.

## Repository layout

```text
apps/
  backend/             Fastify API (TypeScript)
    src/               server, config, db, todos routes/repo/schemas
    test/              Vitest + fastify.inject() suites
    Dockerfile
  frontend/            Vite + React SPA (TypeScript)
    src/               App, components, hooks, api client
    test/              Vitest + @testing-library/react suites
    Dockerfile
    nginx.conf         SPA fallback + /api reverse proxy
specs/
  001-todo-app-mvp/    Feature spec, plan, tasks, contracts, quickstart
docker-compose.yml     db + backend + frontend
tsconfig.base.json     Shared strict TS compiler options
.env.example           Copy to .env before `docker compose up`
```

## API contract

The REST API is defined contract-first in
[`specs/001-todo-app-mvp/contracts/openapi.yaml`](./specs/001-todo-app-mvp/contracts/openapi.yaml):

- `GET /api/v1/health` — liveness + uptime
- `GET /api/v1/todos` — list (newest first)
- `POST /api/v1/todos` — create (description + optional `dueDate`)
- `PATCH /api/v1/todos/:id` — toggle `completed` and/or set/clear `dueDate`
- `DELETE /api/v1/todos/:id` — remove

Errors use a single envelope: `{ error: { code, message, details? } }` with
codes `VALIDATION_ERROR | NOT_FOUND | INTERNAL_ERROR`.

## Workspace scripts

Run from the repo root; they fan out across `apps/*` via npm workspaces:

| Command                          | What it does                                                |
| -------------------------------- | ----------------------------------------------------------- |
| `npm run dev`                    | Start DB in Docker, then run backend + frontend dev servers |
| `npm run dev:db` / `dev:db:down` | Start / stop just the Postgres container                    |
| `npm run build`                  | Build both apps for production                              |
| `npm test`                       | Run Vitest suites in every app                              |
| `npm run lint`                   | Lint every workspace (if configured)                        |
| `npm run docker:up`              | `docker compose up --build`                                 |
| `npm run docker:down`            | `docker compose down`                                       |
| `npm run docker:down:volumes`    | `docker compose down -v` (wipes `pgdata`)                   |

## Documentation

The full design, API, data model, and verification walkthrough live under
[`specs/001-todo-app-mvp/`](./specs/001-todo-app-mvp/):

- [`spec.md`](./specs/001-todo-app-mvp/spec.md) — user stories, requirements, success criteria
- [`plan.md`](./specs/001-todo-app-mvp/plan.md) — technical plan, constitution gate, structure
- [`quickstart.md`](./specs/001-todo-app-mvp/quickstart.md) — full dev guide, env vars, verification against the spec, troubleshooting
- [`data-model.md`](./specs/001-todo-app-mvp/data-model.md) — `todos` schema + API mapping
- [`research.md`](./specs/001-todo-app-mvp/research.md) — decisions and constraints
- [`contracts/openapi.yaml`](./specs/001-todo-app-mvp/contracts/openapi.yaml) — REST contract
- [`tasks.md`](./specs/001-todo-app-mvp/tasks.md) — phase-by-phase implementation log

If something in the one-command start doesn't work, start at
[`quickstart.md`](./specs/001-todo-app-mvp/quickstart.md#common-issues) —
Common issues covers port conflicts, bootstrap failures, and CORS in dev.

### Screenshots Module 1

Tests Before Change
![Before Change](docs/modulo1/BCTests.png)

Testing tasks created
![Tasks Created](docs/modulo1/TasksCreated.png)

Tests After Change
![Tasks Created](docs/modulo1/ACTests.png)

App after change
![Tasks Created](docs/modulo1/AllTasks.png)
![Tasks Created](docs/modulo1/PendingTasks.png)
![Tasks Created](docs/modulo1/NoTasks.png)
