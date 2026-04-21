# Quickstart: Todo App MVP

**Feature**: 001-todo-app-mvp
**Audience**: Developers setting up the project locally after implementation is complete.

This quickstart documents the **developer experience** this plan
commits to. It is the yardstick for whether the delivered monorepo
satisfies the constitution's "runnable locally via a single documented
command" requirement.

## Prerequisites

- Docker Desktop (or Docker Engine) with Compose v2
- Node.js 20 LTS and npm 10+ (only needed if running apps outside
  Docker — the dockerized flow does not require Node locally)
- Git

## One-Command Start (dockerized — primary path)

```bash
git clone <repo-url> spec-kit-todo-app
cd spec-kit-todo-app
cp .env.example .env
docker compose up --build
```

When the three services are healthy:

- Open `http://localhost:8080` in a browser — the Todo app loads.
- The frontend nginx proxies `/api/*` to the backend, so the browser
  only ever talks to `:8080`.

Stop the stack with `Ctrl+C`, or remove everything (including the
`pgdata` volume) with:

```bash
docker compose down -v
```

### Service map

| Service  | Port on host | Image                  | Purpose                                        |
|----------|--------------|------------------------|------------------------------------------------|
| db       | 5432         | `postgres:16-alpine`   | Persistent storage, volume `pgdata`            |
| backend  | 3000         | local build            | Fastify API at `/api/v1/*`                     |
| frontend | 8080         | local build (nginx)    | Serves the SPA and proxies `/api` to backend   |

## Developer Loop (hybrid — optional)

For tight frontend iteration, you can run the DB + backend in Docker
and the frontend with Vite dev server locally:

```bash
docker compose up db backend           # start db + backend
cd apps/frontend
npm install
npm run dev                            # Vite on http://localhost:5173
```

The Vite dev server proxies `/api` to `http://localhost:3000` (backend
container's host port), and backend CORS allows
`http://localhost:5173`.

## Verifying the App Against the Spec

After the stack is up, walk through the P1–P3 user stories from
`spec.md` and confirm each acceptance scenario:

### Story 1 — Capture and see my todos (P1)

1. Open the app with a clean DB. You should see the **empty state**
   (FR-011).
2. Type `Buy milk` and submit. The todo appears immediately (FR-010)
   and a `POST /api/v1/todos` is visible in the Network panel
   returning `201`.
3. Refresh the page. `Buy milk` is still there (FR-005, SC-004).
4. Try submitting an empty or whitespace-only description. The client
   refuses and the server also returns `400 VALIDATION_ERROR` if
   bypassed (FR-002).

### Story 2 — Mark todos complete and active (P2)

1. Click the completion control on `Buy milk`. It renders in a
   visibly distinct style (FR-008) and `PATCH /api/v1/todos/:id`
   returns `200`.
2. Click it again to toggle back to active (FR-007).
3. Refresh — the persisted state matches what you saw (FR-005, SC-004).

### Story 3 — Remove todos (P3)

1. Delete `Buy milk`. It disappears immediately (FR-010) and
   `DELETE /api/v1/todos/:id` returns `204`.
2. Refresh — it stays gone (FR-017).
3. With the list empty, the empty state returns (FR-011).

### Story 4 — Schedule a todo (P2, added in constitution v1.1.0)

1. Create a new todo `Pay rent` and pick a date (e.g., `2026-04-30`)
   using the date input. The todo appears with the date shown
   (FR-020, FR-023). `POST /api/v1/todos` includes
   `"dueDate":"2026-04-30"` and returns `201`.
2. Create another todo `Call mom` without picking a date. It appears
   with no date indicator (FR-023).
3. Edit `Pay rent`, change the date to `2026-05-15`. The displayed
   date updates immediately (FR-010, FR-021);
   `PATCH /api/v1/todos/:id` body is `{ "dueDate": "2026-05-15" }`
   and returns `200`.
4. Edit `Pay rent`, clear the date. The date disappears immediately;
   the `PATCH` body is `{ "dueDate": null }`.
5. Refresh the page. `Pay rent` is still dateless and `Call mom` is
   still dateless; any date changes you made persist (FR-022).
6. Try to submit an invalid date (e.g., `2026-02-30`). The request
   is rejected with `400 VALIDATION_ERROR` and the UI tells the user
   the date is invalid (FR-024). No todo is created or updated.
7. Set a past date (e.g., `2024-01-01`). It's accepted without a
   warning (FR-025); no special "overdue" styling appears.

### Cross-cutting checks

- **Loading state (FR-012)**: Throttle the network in DevTools, hard
  refresh. You should see the loading state briefly before the list
  appears — never a blank screen.
- **Error state (FR-013)**: Stop the backend (`docker compose stop
  backend`), reload the page. The UI shows an error with a retry
  affordance. Start the backend again, click retry, list loads.
- **Rollback (FR-014)**: Keep the backend stopped, try to toggle a
  todo. The UI briefly shows the new state, then rolls back to the
  prior state and surfaces an error — the displayed list always
  matches what is persisted.
- **Responsive (FR-015, SC-005)**: Resize the browser to 320px wide.
  All controls are reachable; no horizontal scroll.

## Backend API smoke test (optional)

Useful when debugging without the UI:

```bash
# Health
curl -s http://localhost:3000/api/v1/health | jq

# List
curl -s http://localhost:3000/api/v1/todos | jq

# Create (no due date)
curl -s -X POST http://localhost:3000/api/v1/todos \
  -H 'content-type: application/json' \
  -d '{"description":"Buy milk"}' | jq

# Create (with a due date)
curl -s -X POST http://localhost:3000/api/v1/todos \
  -H 'content-type: application/json' \
  -d '{"description":"Pay rent","dueDate":"2026-04-30"}' | jq

# Toggle complete (use an id from the list)
curl -s -X PATCH http://localhost:3000/api/v1/todos/<id> \
  -H 'content-type: application/json' \
  -d '{"completed":true}' | jq

# Change the due date
curl -s -X PATCH http://localhost:3000/api/v1/todos/<id> \
  -H 'content-type: application/json' \
  -d '{"dueDate":"2026-05-15"}' | jq

# Clear the due date (null)
curl -s -X PATCH http://localhost:3000/api/v1/todos/<id> \
  -H 'content-type: application/json' \
  -d '{"dueDate":null}' | jq

# Invalid date (expect 400 VALIDATION_ERROR)
curl -s -X POST http://localhost:3000/api/v1/todos \
  -H 'content-type: application/json' \
  -d '{"description":"Nope","dueDate":"2026-02-30"}' | jq

# Delete
curl -s -X DELETE http://localhost:3000/api/v1/todos/<id> -w '%{http_code}\n'
```

## Environment Variables

Documented in `.env.example` at the repo root. Summary:

| Var                 | Used by  | Default (example)                                       |
|---------------------|----------|---------------------------------------------------------|
| `POSTGRES_USER`     | db       | `todo`                                                  |
| `POSTGRES_PASSWORD` | db       | `todo`                                                  |
| `POSTGRES_DB`       | db       | `todo`                                                  |
| `DATABASE_URL`      | backend  | `postgres://todo:todo@db:5432/todo`                     |
| `PORT`              | backend  | `3000`                                                  |
| `LOG_LEVEL`         | backend  | `info`                                                  |
| `CORS_ORIGIN`       | backend  | `http://localhost:5173` (dev only; ignored under nginx) |
| `VITE_API_BASE_URL` | frontend | `/api/v1` (default works with the nginx proxy)          |

## Common issues

- **"port 5432 already in use"**: Another Postgres is running locally.
  Either stop it or change the host port in `docker-compose.yml`
  (container port stays `5432`; `DATABASE_URL` inside Compose still
  uses `db:5432`).
- **"table todos does not exist"**: The backend bootstrap failed to
  apply `init.sql`. Check backend logs. Re-run with
  `docker compose up --build backend`.
- **"CORS blocked" in dev**: Confirm `CORS_ORIGIN` in `.env` matches
  the Vite dev URL (default `http://localhost:5173`).

## What this quickstart is NOT

- Not a production deployment guide. The Dockerfiles are suitable for
  local and single-host deployments; production hardening (TLS,
  secrets manager, managed Postgres, log shipping) is out of scope for
  v1.
- Not a testing guide. Run `npm test` from each app directory to
  execute Vitest suites once implemented.
