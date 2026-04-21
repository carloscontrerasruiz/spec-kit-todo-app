# Phase 1 Data Model: Todo App MVP

**Feature**: 001-todo-app-mvp
**Date**: 2026-04-21
**Source**: Derived from `spec.md` (Key Entities, Functional Requirements) and `constitution.md` (Technical Standards: Data model v1, constitution v1.1.0).

## Entities

### Todo

A single personal task owned by the implicit single user of the
deployment.

| Field        | Type                      | Required | Default    | Notes |
|--------------|---------------------------|----------|------------|-------|
| `id`         | UUID (v4)                 | Yes      | `gen_random_uuid()` (server) | Immutable. Generated server-side so clients never need to mint IDs. |
| `description`| string (1–500 chars, trimmed) | Yes  | —          | Must be non-empty after trimming (FR-002). Max 500 chars (spec Assumption + FR-016). |
| `completed`  | boolean                   | Yes      | `false`    | Freely toggleable (FR-006/FR-007). |
| `created_at` | timestamptz               | Yes      | `now()` (server) | Set at creation; not mutable by clients (FR-003). Used for stable ordering across sessions (FR-005 + spec Assumption on default ordering). |
| `due_date`   | date (calendar, no time, no TZ) | No | `NULL`     | Optional per-todo due date (FR-020–FR-025). `NULL` means "no due date". Past dates are accepted (FR-025). Does NOT affect list ordering in v1. |

**Identity**: `id` is the sole identifier. Clients address todos by `id` in API paths.

**Ordering**: The default list ordering is `created_at DESC, id DESC`
(most-recent first). Using `id` as a tiebreaker guarantees a stable
order even if two rows share a `created_at` (unlikely at v1 scale but
cheap to guarantee).

## Validation Rules

Sourced directly from functional requirements:

- **FR-001 / FR-002**: On create, `description` MUST be a string that,
  after trimming leading/trailing whitespace, has length ≥ 1. Empty or
  whitespace-only descriptions are rejected with
  `400 VALIDATION_ERROR` and `details.field = "description"`.
- **FR-016**: `description` length after trim MUST be ≤ 500
  characters. Violations return `400 VALIDATION_ERROR` with a clear
  message.
- **FR-003**: `created_at` is server-assigned. Any client-provided
  value is ignored.
- **FR-006 / FR-007 / FR-021**: `completed` and `due_date` are the
  mutable fields via `PATCH /api/v1/todos/:id` in v1. The request body
  MUST contain at least one of them (`minProperties: 1`); any other
  field is rejected (`additionalProperties: false`). Omitting a field
  leaves its current value unchanged. Sending `dueDate: null`
  explicitly clears an existing due date (FR-021).
- **FR-017**: Delete is a hard delete. No soft-delete flag exists; the
  row is physically removed. This is a deliberate v1 choice (spec
  Assumption: hard-deleted).
- **FR-020 / FR-024**: `due_date` on create is optional. When present,
  it MUST be either `null` or a string matching `YYYY-MM-DD` that
  parses to a real calendar day. Invalid values (malformed, non-date,
  or non-existent days like `2026-02-30`) are rejected with
  `400 VALIDATION_ERROR` and `details.field = "dueDate"`. The
  PostgreSQL `date` type is the final authority — any value that
  passes the regex but fails `date` parsing is also rejected.
- **FR-022**: Persistence of `due_date` (including "no date") follows
  the same durability guarantees as every other field.
- **FR-025**: Past dates are accepted. v1 does NOT surface any
  "overdue" styling, and `due_date` does NOT affect ordering or
  filtering.

## State Transitions

A Todo has a tiny state machine on `completed`:

```text
            toggle (PATCH completed=true)
            ─────────────────────────────▶
 [active]                                    [completed]
            ◀─────────────────────────────
            toggle (PATCH completed=false)

            delete (DELETE /:id)                 delete (DELETE /:id)
            ─────────────▶  [removed]  ◀─────────────
```

- `[active]` and `[completed]` are interchangeable in both directions
  (FR-007).
- Both states can transition to `[removed]` (FR-009).
- `[removed]` is terminal; there is no restore in v1 (spec Assumption:
  no trash, no undo).

## Relational Schema (PostgreSQL)

```sql
-- apps/backend/src/db/init.sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;  -- provides gen_random_uuid()

CREATE TABLE IF NOT EXISTS todos (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    description text        NOT NULL
                CHECK (char_length(btrim(description)) BETWEEN 1 AND 500),
    completed   boolean     NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    due_date    date        NULL
);

-- Ordering index for the default list query
CREATE INDEX IF NOT EXISTS todos_created_at_desc_idx
    ON todos (created_at DESC, id DESC);
```

**Schema notes**:

- `CHECK` on `description` is the DB-level guard for FR-002 + FR-016.
  The API layer also validates (defense in depth), but the DB is the
  final authority — satisfies constitution IV ("The data model MUST
  enforce basic invariants").
- `due_date` is a Postgres `date` (calendar-only; no time, no
  timezone). This makes the "scheduled for April 30" semantics
  exact — the value does not shift with timezone and the type rejects
  non-existent calendar days (e.g., Feb 30) natively, satisfying
  FR-024 at the DB layer.
- `pgcrypto` is used for `gen_random_uuid()`. It's available in the
  official `postgres:16-alpine` image.
- No triggers, no views, no stored procedures in v1 (Principle I).

## Forward Compatibility (FR-019 + Principle V)

The data model is explicitly shaped so that per-user ownership can be
added in a later version **without rewriting the client**:

- Add a nullable `user_id uuid` column to `todos`. Existing rows stay
  `NULL` until migrated.
- Add an index on `(user_id, created_at DESC, id DESC)` to keep list
  queries fast when scoped per user.
- The API layer will start deriving `user_id` from an auth middleware
  and scoping every repository call by it. Route signatures and
  response shapes do NOT change.

No part of v1 hardcodes "single user" beyond the absence of a
`user_id` column. There is no global singleton state, no "owner"
concept leaked into the API, and no client assumption that the todo
list is shared.

## Derived API Contract Mapping

| Entity field | Wire field (JSON, camelCase) | Where it appears |
|--------------|------------------------------|------------------|
| `id`         | `id` (string, UUID)          | All responses |
| `description`| `description` (string)       | Create request, all responses |
| `completed`  | `completed` (boolean)        | Update request, all responses |
| `created_at` | `createdAt` (string, ISO 8601 / RFC 3339) | All responses (never in requests) |
| `due_date`   | `dueDate` (string `YYYY-MM-DD`, or `null`) | Create request (optional), Update request (optional; `null` clears), all responses |

The DB uses `snake_case`; the API wire format uses `camelCase`. The
mapping happens in exactly one place — the repository layer — so the
rest of the backend and the frontend never see `snake_case`.

**Date serialization note**: `due_date` is serialized as the plain
`YYYY-MM-DD` string, NOT as a full ISO datetime. The backend
explicitly formats the Postgres `date` value with `to_char(due_date,
'YYYY-MM-DD')` (or the node-postgres date type parser configured to
return the string form) so the wire value never carries a time or
timezone.

## Out of Scope (v1)

Explicitly NOT in the v1 data model, per constitution Principle I
(v1.1.0) and spec Key Entities:

- `user_id` / ownership (see Forward Compatibility above).
- `updated_at` — v1 does not surface last-modified anywhere; adding
  it is cheap later.
- `priority`, `tags`, `notes`, `reminders`, `recurrence` — all
  explicitly out-of-scope per constitution I.
- `due_time` / time-of-day component on `due_date` — v1 stores a
  calendar date only. A future phase can migrate `due_date date` to
  a composite `due_at timestamptz` or add a separate column without
  breaking the API (additive field).
- Any "overdue" flag or computed status — v1 does not surface
  overdue in any form (FR-025).
- Soft-delete flag or `deleted_at` — spec Assumption: hard-delete.
