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

// Each method is stubbed here; user-story phases replace the body with
// real SQL (T026, T037, T045, T054). Throwing NOT_IMPLEMENTED surfaces any
// accidental wiring-up before the matching phase lands.
export function createTodoRepository(pool: pg.Pool): TodoRepository {
  void pool;
  return {
    async list() {
      throw new AppError(
        "INTERNAL_ERROR",
        "repository.list not implemented yet (US1 / T026)",
      );
    },
    async create(_input: CreateTodoInput) {
      void _input;
      throw new AppError(
        "INTERNAL_ERROR",
        "repository.create not implemented yet (US1 / T026)",
      );
    },
    async update(_id: string, _patch: UpdateTodoInput) {
      void _id;
      void _patch;
      throw new AppError(
        "INTERNAL_ERROR",
        "repository.update not implemented yet (US2 / T037)",
      );
    },
    async remove(_id: string) {
      void _id;
      throw new AppError(
        "INTERNAL_ERROR",
        "repository.remove not implemented yet (US3 / T054)",
      );
    },
  };
}
