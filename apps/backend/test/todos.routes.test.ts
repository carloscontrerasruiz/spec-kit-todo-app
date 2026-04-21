import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/server.js";
import type { Config } from "../src/config.js";
import { AppError } from "../src/errors.js";
import type {
  CreateTodoInput,
  Todo,
  TodoRepository,
  UpdateTodoInput,
} from "../src/todos/repository.js";

const testConfig: Config = {
  DATABASE_URL: "postgres://todo:todo@localhost:5432/todo",
  PORT: 0,
  LOG_LEVEL: "silent",
  CORS_ORIGIN: "http://localhost:5173",
};

// In-memory test repository. Each test suite gets a fresh instance so the
// route layer can be exercised deterministically without a live Postgres.
// The shape (especially createdAt ordering + rowCount-style NOT_FOUND) is
// designed to match what src/todos/repository.ts produces against Postgres.
interface FakeRepoOptions {
  seed?: Todo[];
  failList?: boolean;
  failCreate?: boolean;
}

function createFakeRepo(options: FakeRepoOptions = {}): TodoRepository {
  const store: Todo[] = (options.seed ?? []).map((t) => ({ ...t }));
  let counter = 0;

  const nextId = (): string => {
    counter += 1;
    const hex = counter.toString(16).padStart(12, "0");
    return `00000000-0000-4000-8000-${hex}`;
  };

  return {
    async list() {
      if (options.failList === true) {
        throw new AppError("INTERNAL_ERROR", "boom");
      }
      return [...store].sort((a, b) => {
        if (a.createdAt === b.createdAt) return a.id < b.id ? 1 : -1;
        return a.createdAt < b.createdAt ? 1 : -1;
      });
    },
    async create(input: CreateTodoInput) {
      if (options.failCreate === true) {
        throw new AppError("INTERNAL_ERROR", "boom");
      }
      const trimmed = input.description.trim();
      if (trimmed.length === 0 || trimmed.length > 500) {
        throw new AppError(
          "VALIDATION_ERROR",
          "description must be a non-empty string (max 500 chars)",
          { field: "description" },
        );
      }
      const todo: Todo = {
        id: nextId(),
        description: trimmed,
        completed: false,
        createdAt: new Date(Date.now() + counter).toISOString(),
        dueDate: input.dueDate ?? null,
      };
      store.unshift(todo);
      return todo;
    },
    async update(id: string, _patch: UpdateTodoInput) {
      void _patch;
      const idx = store.findIndex((t) => t.id === id);
      if (idx === -1) {
        throw new AppError("NOT_FOUND", "todo not found");
      }
      return store[idx]!;
    },
    async remove(id: string) {
      const idx = store.findIndex((t) => t.id === id);
      if (idx === -1) {
        throw new AppError("NOT_FOUND", "todo not found");
      }
      store.splice(idx, 1);
    },
  };
}

async function build(repo: TodoRepository): Promise<FastifyInstance> {
  const app = await buildApp({
    config: testConfig,
    skipDbBootstrap: true,
    repository: repo,
  });
  await app.ready();
  return app;
}

describe("GET /api/v1/todos", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("returns 200 and an empty array when there are no todos", async () => {
    app = await build(createFakeRepo());
    const res = await app.inject({ method: "GET", url: "/api/v1/todos" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it("returns the list ordered by createdAt DESC, id DESC", async () => {
    const seed: Todo[] = [
      {
        id: "00000000-0000-4000-8000-000000000001",
        description: "older",
        completed: false,
        createdAt: "2026-04-20T10:00:00.000Z",
        dueDate: null,
      },
      {
        id: "00000000-0000-4000-8000-000000000002",
        description: "newer",
        completed: false,
        createdAt: "2026-04-21T10:00:00.000Z",
        dueDate: null,
      },
    ];
    app = await build(createFakeRepo({ seed }));
    const res = await app.inject({ method: "GET", url: "/api/v1/todos" });
    expect(res.statusCode).toBe(200);
    const body = res.json() as Todo[];
    expect(body.map((t) => t.description)).toEqual(["newer", "older"]);
    for (const todo of body) {
      expect(todo).toHaveProperty("id");
      expect(todo).toHaveProperty("description");
      expect(todo).toHaveProperty("completed");
      expect(todo).toHaveProperty("createdAt");
      expect(todo).toHaveProperty("dueDate");
    }
  });
});

describe("POST /api/v1/todos", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await build(createFakeRepo());
  });

  afterEach(async () => {
    await app.close();
  });

  it("creates a todo and returns 201 + Location header matching the new id", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: "Buy milk" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as Todo;
    expect(body.description).toBe("Buy milk");
    expect(body.completed).toBe(false);
    expect(body.dueDate).toBeNull();
    expect(typeof body.id).toBe("string");
    expect(body.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const location = res.headers["location"];
    expect(location).toBe(`/api/v1/todos/${body.id}`);
  });

  it("rejects an empty description with 400 VALIDATION_ERROR on details.field=description", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: "" },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as {
      error: { code: string; message: string; details?: { field?: string } };
    };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details?.field).toBe("description");
  });

  it("rejects a whitespace-only description with 400 VALIDATION_ERROR", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: "   \t  " },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as {
      error: { code: string; details?: { field?: string } };
    };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details?.field).toBe("description");
  });

  it("rejects a description longer than 500 characters with 400 VALIDATION_ERROR", async () => {
    const tooLong = "x".repeat(501);
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: tooLong },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as {
      error: { code: string; details?: { field?: string } };
    };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details?.field).toBe("description");
  });

  it("rejects a payload missing description with 400 VALIDATION_ERROR", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: {},
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as { error: { code: string } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects unknown fields (additionalProperties=false) with 400 VALIDATION_ERROR", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: "ok", bogus: 1 },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as { error: { code: string } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });
});
