import type pg from "pg";
import { AppError } from "../errors.js";

export interface Todo {
  id: string;
  description: string;
  completed: boolean;
  createdAt: string;
  dueDate: string | null;
}

export interface TodoRow {
  id: string;
  description: string;
  completed: boolean;
  created_at: Date | string;
  due_date: string | null;
}

// Map DB snake_case row → wire camelCase Todo per data-model.md §Derived
// API Contract Mapping. `due_date` comes back as a plain YYYY-MM-DD string
// thanks to the DATE type parser installed in src/db/pool.ts. `created_at`
// is a `timestamptz` and returns as a JS Date; we serialize to ISO 8601.
export function rowToTodo(row: TodoRow): Todo {
  const createdAt =
    row.created_at instanceof Date
      ? row.created_at.toISOString()
      : new Date(row.created_at).toISOString();
  return {
    id: row.id,
    description: row.description,
    completed: row.completed,
    createdAt,
    dueDate: row.due_date,
  };
}

export interface CreateTodoInput {
  description: string;
  dueDate?: string | null;
}

export interface UpdateTodoInput {
  completed?: boolean;
  dueDate?: string | null;
}

export interface TodoRepository {
  list(): Promise<Todo[]>;
  create(input: CreateTodoInput): Promise<Todo>;
  update(id: string, patch: UpdateTodoInput): Promise<Todo>;
  remove(id: string): Promise<void>;
}

// Postgres surfaces malformed / out-of-range dates through SQLSTATE
// 22007 (invalid_datetime_format) and 22008 (datetime_field_overflow).
// Map both to a user-facing VALIDATION_ERROR anchored on the dueDate
// field per data-model.md §Validation Rules FR-024. Non-date errors are
// re-thrown untouched so the global error handler can log them.
function mapDateError(err: unknown): unknown {
  const code = (err as { code?: unknown })?.code;
  if (code === "22007" || code === "22008") {
    return new AppError(
      "VALIDATION_ERROR",
      "dueDate is not a valid calendar date",
      { field: "dueDate" },
    );
  }
  return err;
}

// User-story phases replace each stub with real SQL — US1 lands list+create
// here (T026), US2 adds update (T037), US4 extends create/update for
// dueDate (T045), and US3 adds remove (T054). Stubs that are not yet
// implemented throw INTERNAL_ERROR so accidental wiring fails loudly.
export function createTodoRepository(pool: pg.Pool): TodoRepository {
  return {
    async list() {
      const { rows } = await pool.query<TodoRow>(
        `SELECT id, description, completed, created_at, due_date
           FROM todos
          ORDER BY created_at DESC, id DESC`,
      );
      return rows.map(rowToTodo);
    },

    async create(input: CreateTodoInput) {
      const trimmed = input.description.trim();
      if (trimmed.length < 1 || trimmed.length > 500) {
        throw new AppError(
          "VALIDATION_ERROR",
          "description must be a non-empty string (max 500 chars)",
          { field: "description" },
        );
      }
      const dueDate = input.dueDate ?? null;
      try {
        const { rows } = await pool.query<TodoRow>(
          `INSERT INTO todos (description, due_date)
                VALUES ($1, $2)
             RETURNING id, description, completed, created_at, due_date`,
          [trimmed, dueDate],
        );
        const row = rows[0];
        if (row === undefined) {
          throw new AppError("INTERNAL_ERROR", "insert returned no row");
        }
        return rowToTodo(row);
      } catch (err) {
        throw mapDateError(err);
      }
    },

    async update(id: string, patch: UpdateTodoInput) {
      // Dynamic SET clause built from the fields present in `patch`. Each
      // field is parameterized ($1, $2, ...) so user input is never
      // interpolated into SQL. The final parameter is always the id.
      const assignments: string[] = [];
      const values: unknown[] = [];
      if (patch.completed !== undefined) {
        values.push(patch.completed);
        assignments.push(`completed = $${values.length}`);
      }
      if (patch.dueDate !== undefined) {
        values.push(patch.dueDate);
        assignments.push(`due_date = $${values.length}`);
      }
      if (assignments.length === 0) {
        // Ajv `minProperties: 1` normally catches this at the route layer;
        // guard here so direct repository callers still get a clean error.
        throw new AppError(
          "VALIDATION_ERROR",
          "update body must include at least one of completed, dueDate",
        );
      }
      values.push(id);
      const idParam = `$${values.length}`;
      const sql = `
        UPDATE todos
           SET ${assignments.join(", ")}
         WHERE id = ${idParam}
         RETURNING id, description, completed, created_at, due_date
      `;
      let rows: TodoRow[];
      let rowCount: number | null;
      try {
        const result = await pool.query<TodoRow>(sql, values);
        rows = result.rows;
        rowCount = result.rowCount;
      } catch (err) {
        throw mapDateError(err);
      }
      if (rowCount === 0 || rows[0] === undefined) {
        throw new AppError("NOT_FOUND", "todo not found");
      }
      return rowToTodo(rows[0]);
    },

    async remove(id: string) {
      const result = await pool.query(
        `DELETE FROM todos WHERE id = $1`,
        [id],
      );
      if (result.rowCount === 0) {
        throw new AppError("NOT_FOUND", "todo not found");
      }
    },
  };
}
