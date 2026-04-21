-- Todo App MVP — relational schema bootstrap
-- Authoritative source: specs/001-todo-app-mvp/data-model.md §Relational Schema.
-- Executed idempotently on backend startup by src/db/bootstrap.ts.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS todos (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    description text        NOT NULL
                CHECK (char_length(btrim(description)) BETWEEN 1 AND 500),
    completed   boolean     NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    due_date    date        NULL
);

CREATE INDEX IF NOT EXISTS todos_created_at_desc_idx
    ON todos (created_at DESC, id DESC);
