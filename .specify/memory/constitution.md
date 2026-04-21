<!--
Sync Impact Report
==================
Version change: 1.0.0 → 1.1.0
Bump rationale: MINOR — materially expanded v1 scope. Due dates (calendar
date only, optional, per-todo) are now in scope for v1; they were previously
listed as an explicit exclusion under Principle I. The v1 data model
definition is updated to include the new optional `dueDate` attribute.
No principle is weakened or redefined, and no governance rule changes.

Modified principles:
  - I. Simplicity & Minimalism (YAGNI) — exclusion list amended: removed
    "deadlines" (now in scope for v1 as an optional per-todo calendar date).
    Retained: auth, multi-user, collaboration, prioritization, reminders,
    notifications, tags, search, and recurrence.

Modified sections:
  - Technical Standards → Data model (v1): added `dueDate` (optional calendar
    date) alongside the existing required fields. Still no other attributes.

Added sections:
  - None.

Removed sections:
  - None.

Templates requiring updates:
  - ✅ .specify/templates/plan-template.md — no structural change needed;
       Constitution Check gate is generic.
  - ✅ .specify/templates/spec-template.md — no structural change needed.
  - ✅ .specify/templates/tasks-template.md — no structural change needed.
  - ✅ .cursor/rules/specify-rules.mdc — already points at the active plan.

Downstream artifacts updated in this amendment:
  - specs/001-todo-app-mvp/spec.md (new user story, FRs, entity field,
    assumption)
  - specs/001-todo-app-mvp/plan.md (summary + re-evaluated Constitution Check)
  - specs/001-todo-app-mvp/research.md (added due-date decision)
  - specs/001-todo-app-mvp/data-model.md (added due_date column + validation)
  - specs/001-todo-app-mvp/contracts/openapi.yaml (added dueDate to Todo,
    CreateTodoRequest, UpdateTodoRequest)
  - specs/001-todo-app-mvp/quickstart.md (updated smoke tests + verification)
  - specs/001-todo-app-mvp/checklists/requirements.md (revalidated)

Follow-up TODOs:
  - None.

Prior amendments:
  - 1.0.0 (2026-04-21): Initial ratification from the raw template.
    Established the five governing principles, tech standards, and
    workflow gates.
-->

# Todo App Constitution

## Core Principles

### I. Simplicity & Minimalism (YAGNI)

The product MUST deliver only the features explicitly scoped for the current
version. For v1 this means: create, view, complete, delete, and optionally
schedule (a single calendar due date) personal todo items — nothing more.
Advanced capabilities (multi-user accounts, authentication, collaboration,
prioritization, reminders, notifications, tags, search, recurrence) MUST NOT
be introduced into v1 even when they appear "easy to add". Every proposed
feature, dependency, or abstraction MUST be justified against current
user-visible value; speculative flexibility is rejected.

**Rationale**: The PRD explicitly defines success as a clean, reliable core
experience. Scope discipline is the single strongest lever for shipping a
polished product and keeping the codebase understandable.

### II. User-Centric Responsiveness

User-facing interactions MUST feel instantaneous under normal conditions. The
UI MUST reflect user actions (add, complete, delete) without waiting on a
full round-trip when safe to do so (e.g., optimistic updates with rollback on
failure). Completed todos MUST be visually distinct from active ones. The
interface MUST work on both desktop and mobile viewports. Every screen MUST
handle three states explicitly: **empty**, **loading**, and **error**, with
messaging that tells the user what happened and what to do next. No
onboarding, tutorials, or modal explanations are permitted — the interface
MUST be self-evident.

**Rationale**: The PRD treats perceived performance and UX clarity as
first-class success criteria. Making these non-negotiable prevents them from
being deprioritized during implementation trade-offs.

### III. Clear & Stable API Contracts

The backend MUST expose a small, well-defined HTTP API covering CRUD on todo
items. Endpoints, request/response schemas, status codes, and error formats
MUST be documented before or alongside implementation (contract-first). The
API MUST use consistent resource semantics (e.g., REST-style verbs and
predictable paths). Breaking changes to a shipped endpoint MUST be made via a
new versioned path or a deprecation window — never silently. The contract is
the boundary between frontend and backend and between v1 and any future
evolution.

**Rationale**: A stable, documented contract is what enables the frontend to
stay fast and the backend to evolve independently. It is also the primary
artifact that allows future additions (auth, multi-user) without rewriting
the client.

### IV. Data Durability & Consistency

Todo data MUST persist reliably across page refreshes, server restarts, and
user sessions. Every state-changing operation (create, update, delete) MUST
either fully succeed server-side before being treated as durable, or be
rolled back on the client with a visible error. The data model MUST enforce
basic invariants (e.g., a todo has an id, a non-empty description, a boolean
completion status, and a creation timestamp). Silent data loss is a release
blocker.

**Rationale**: The PRD calls out "stability across refreshes and sessions"
as a success criterion. A todo app that loses tasks is not usable at any
scope, regardless of feature count.

### V. Maintainability & Forward Compatibility

The codebase MUST be structured so that a new developer can locate, read,
and safely modify any feature within a single session. Frontend, backend,
and data layers MUST be separated cleanly; cross-layer leakage (e.g., the UI
reaching into DB internals) is forbidden. Architecture decisions MUST NOT
preclude future addition of authentication, multi-user support, or
additional fields on a todo — but these capabilities MUST NOT be scaffolded
speculatively in v1. Code SHOULD prefer clarity over cleverness; obvious,
boring solutions are preferred.

**Rationale**: The PRD requires that the system be "easy to understand,
deploy, and extend by future developers" while also remaining minimal.
Principle V is how Principles I and III stay compatible long-term.

## Technical Standards

- **Architecture**: Full-stack application with a clearly separated frontend
  and backend, communicating exclusively through the documented HTTP API.
  Direct database access from the frontend is forbidden.
- **Data model (v1)**: A todo item has at minimum `id`, `description`
  (non-empty string), `completed` (boolean), and `createdAt` (timestamp),
  plus an optional `dueDate` (calendar date, no time component). The
  `dueDate` is nullable; a null or absent value means "no due date".
  Additional fields MUST NOT be introduced without an accompanying
  user-facing requirement.
- **Persistence**: A durable store (file-backed, SQLite, or equivalent RDBMS)
  MUST be used. In-memory-only storage is not acceptable for any environment
  a user can reach, including demos.
- **Error handling**: The backend MUST return structured error responses
  with an HTTP status code and a machine-readable error body. The frontend
  MUST surface user-actionable messages and MUST NOT crash, blank-screen, or
  silently swallow failures.
- **Performance budget**: Core interactions (add, toggle complete, delete)
  MUST feel sub-100ms to the user on a typical broadband connection.
  Initial list load SHOULD complete within 1 second for up to at least a
  few hundred todos.
- **Responsiveness**: The UI MUST remain functional and readable at viewport
  widths from 320px (small phone) through desktop.
- **Dependencies**: New runtime dependencies MUST be justified against
  Principle I. Prefer the platform and standard library first.
- **Deployment**: The application MUST be runnable locally via a single
  documented command (e.g., `make dev`, `npm run dev`, or equivalent) and
  deployable as a small number of artifacts.

## Development Workflow & Quality Gates

- **Spec-first**: All features flow through the Spec Kit workflow
  (`/speckit.specify` → `/speckit.plan` → `/speckit.tasks` →
  `/speckit.implement`). Ad-hoc implementation without a spec is not
  permitted for user-visible behavior.
- **Constitution Check gate**: Every plan.md MUST include an explicit
  Constitution Check that names any principle at risk and the justification
  or mitigation. Unjustified violations block the plan.
- **Review gate**: Changes touching the public API, data model, or error
  contract MUST be reviewed against Principles III and IV before merge.
- **Testing posture**: Automated tests are encouraged but not mandated for
  v1. When tests exist, they MUST cover (a) happy-path CRUD on the API and
  (b) the three UI states (empty, loading, error) for the todo list screen.
- **Scope control**: Any PR introducing features not present in the current
  spec.md MUST be either scoped down or deferred to a future iteration — no
  stealth features.
- **Observability**: The backend SHOULD log request method, path, status
  code, and latency at minimum. Verbose or structured logging is encouraged
  but MUST NOT leak user data.

## Governance

This constitution supersedes informal conventions and personal preference.
Any practice, pattern, or dependency that conflicts with a principle MUST
either be changed or trigger an amendment with explicit justification.

**Amendment procedure**:

1. Propose the change as an edit to `.specify/memory/constitution.md` with
   a Sync Impact Report describing version bump, modified principles, and
   affected templates.
2. Verify and update dependent artifacts: `plan-template.md`,
   `spec-template.md`, `tasks-template.md`, and any runtime guidance docs.
3. Record the new version, ratification date (unchanged), and last-amended
   date (today).

**Versioning policy** (semantic):

- **MAJOR**: Removal or backward-incompatible redefinition of a principle
  or governance rule.
- **MINOR**: Addition of a new principle, section, or materially expanded
  guidance.
- **PATCH**: Clarifications, wording, or typo fixes with no semantic change.

**Compliance review**: At the start of every feature plan, the author MUST
re-read the Core Principles and declare compliance in the plan's
Constitution Check section. At PR time, reviewers MUST verify the
declaration is accurate.

Runtime development guidance (tooling, shortcuts, agent instructions) lives
in `.cursor/rules/specify-rules.mdc` and related rule files; those files
MUST NOT contradict this constitution.

**Version**: 1.1.0 | **Ratified**: 2026-04-21 | **Last Amended**: 2026-04-21
