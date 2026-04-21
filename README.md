# Todo App MVP

A single-user todo web app delivered as a monorepo with a **Fastify + TypeScript** backend,
a **Vite + React + TypeScript** frontend, and a **PostgreSQL 16** database, orchestrated
via Docker Compose.

## One-command start

```bash
cp .env.example .env
docker compose up --build
```

Then open http://localhost:8080.

## Full developer guide

See the feature quickstart for the complete setup, service map, verification steps
against the spec, environment variables, and troubleshooting:

- [`specs/001-todo-app-mvp/quickstart.md`](./specs/001-todo-app-mvp/quickstart.md)

## Repository layout

```text
apps/
  backend/   Fastify API (TypeScript)
  frontend/  Vite + React SPA (TypeScript)
specs/
  001-todo-app-mvp/   Feature spec, plan, tasks, contracts
```

## Workspace scripts

Run from the repo root; they fan out across `apps/*` via npm workspaces:

| Command                 | What it does                                  |
|-------------------------|-----------------------------------------------|
| `npm run dev`           | Run backend and frontend dev servers          |
| `npm run build`         | Build both apps for production                |
| `npm test`              | Run Vitest suites in every app                |
| `npm run docker:up`     | `docker compose up --build`                   |
| `npm run docker:down`   | `docker compose down`                         |
