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
  failUpdate?: boolean;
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
    async update(id: string, patch: UpdateTodoInput) {
      if (options.failUpdate === true) {
        throw new AppError("INTERNAL_ERROR", "boom");
      }
      const idx = store.findIndex((t) => t.id === id);
      if (idx === -1) {
        throw new AppError("NOT_FOUND", "todo not found");
      }
      const current = store[idx]!;
      const next: Todo = {
        ...current,
        ...(patch.completed !== undefined ? { completed: patch.completed } : {}),
        ...(patch.dueDate !== undefined ? { dueDate: patch.dueDate } : {}),
      };
      store[idx] = next;
      return next;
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

describe("PATCH /api/v1/todos/:id", () => {
  let app: FastifyInstance;

  const seedTodo: Todo = {
    id: "00000000-0000-4000-8000-0000000000a1",
    description: "Toggle me",
    completed: false,
    createdAt: "2026-04-21T10:00:00.000Z",
    dueDate: null,
  };

  afterEach(async () => {
    await app.close();
  });

  it("toggles completed=true and returns 200 with the updated Todo", async () => {
    app = await build(createFakeRepo({ seed: [seedTodo] }));
    const res = await app.inject({
      method: "PATCH",
      url: `/api/v1/todos/${seedTodo.id}`,
      payload: { completed: true },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as Todo;
    expect(body.id).toBe(seedTodo.id);
    expect(body.completed).toBe(true);
    expect(body.description).toBe(seedTodo.description);
    expect(body.dueDate).toBeNull();
  });

  it("toggles completed back to false and returns 200", async () => {
    app = await build(
      createFakeRepo({ seed: [{ ...seedTodo, completed: true }] }),
    );
    const res = await app.inject({
      method: "PATCH",
      url: `/api/v1/todos/${seedTodo.id}`,
      payload: { completed: false },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as Todo;
    expect(body.completed).toBe(false);
  });

  it("returns 404 NOT_FOUND for an unknown id", async () => {
    app = await build(createFakeRepo({ seed: [seedTodo] }));
    const res = await app.inject({
      method: "PATCH",
      url: "/api/v1/todos/00000000-0000-4000-8000-0000000000ff",
      payload: { completed: true },
    });
    expect(res.statusCode).toBe(404);
    const body = res.json() as { error: { code: string } };
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("rejects an empty body {} with 400 VALIDATION_ERROR (minProperties)", async () => {
    app = await build(createFakeRepo({ seed: [seedTodo] }));
    const res = await app.inject({
      method: "PATCH",
      url: `/api/v1/todos/${seedTodo.id}`,
      payload: {},
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as { error: { code: string } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects unknown fields (additionalProperties=false) with 400 VALIDATION_ERROR", async () => {
    app = await build(createFakeRepo({ seed: [seedTodo] }));
    const res = await app.inject({
      method: "PATCH",
      url: `/api/v1/todos/${seedTodo.id}`,
      payload: { completed: true, bogus: "x" },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as { error: { code: string } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a non-boolean completed with 400 VALIDATION_ERROR on details.field=completed", async () => {
    app = await build(createFakeRepo({ seed: [seedTodo] }));
    const res = await app.inject({
      method: "PATCH",
      url: `/api/v1/todos/${seedTodo.id}`,
      payload: { completed: "yes" },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as {
      error: { code: string; details?: { field?: string } };
    };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details?.field).toBe("completed");
  });
});

// T043 (US4): contract tests for the dueDate field on POST + PATCH.
// Validates the shape that US4 layers on top of the v1.0 contract:
//   - dueDate is optional on create; omission and null both persist as null
//   - malformed dueDate strings are rejected at Ajv layer via pattern
//   - non-existent calendar days (e.g. 2026-02-30) are rejected in the
//     route layer before the repository runs, mapped to VALIDATION_ERROR
//     with details.field = "dueDate"
//   - PATCH can set a new dueDate and can also clear one with dueDate: null
describe("Todos routes — dueDate (US4)", () => {
  let app: FastifyInstance;

  afterEach(async () => {
    await app.close();
  });

  it("POST accepts a valid dueDate and echoes it back on 201", async () => {
    app = await build(createFakeRepo());
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: "Dentist", dueDate: "2026-04-30" },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as Todo;
    expect(body.dueDate).toBe("2026-04-30");
  });

  it("POST with dueDate: null returns 201 and stores null", async () => {
    app = await build(createFakeRepo());
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: "Open-ended", dueDate: null },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as Todo;
    expect(body.dueDate).toBeNull();
  });

  it("POST with malformed dueDate (wrong separator) returns 400 VALIDATION_ERROR on dueDate", async () => {
    app = await build(createFakeRepo());
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: "Bad format", dueDate: "2026/04/30" },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as {
      error: { code: string; details?: { field?: string } };
    };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details?.field).toBe("dueDate");
  });

  it("POST with a non-existent calendar day returns 400 VALIDATION_ERROR on dueDate", async () => {
    app = await build(createFakeRepo());
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/todos",
      payload: { description: "Fake day", dueDate: "2026-02-30" },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as {
      error: { code: string; details?: { field?: string } };
    };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details?.field).toBe("dueDate");
  });

  it("PATCH setting a new dueDate returns 200 with updated Todo", async () => {
    const seed: Todo = {
      id: "00000000-0000-4000-8000-0000000000b1",
      description: "Schedule me",
      completed: false,
      createdAt: "2026-04-21T10:00:00.000Z",
      dueDate: null,
    };
    app = await build(createFakeRepo({ seed: [seed] }));
    const res = await app.inject({
      method: "PATCH",
      url: `/api/v1/todos/${seed.id}`,
      payload: { dueDate: "2026-05-15" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as Todo;
    expect(body.dueDate).toBe("2026-05-15");
  });

  it("PATCH with dueDate: null clears the field (subsequent GET shows null)", async () => {
    const seed: Todo = {
      id: "00000000-0000-4000-8000-0000000000b2",
      description: "Clear me",
      completed: false,
      createdAt: "2026-04-21T10:00:00.000Z",
      dueDate: "2026-05-15",
    };
    app = await build(createFakeRepo({ seed: [seed] }));

    const patch = await app.inject({
      method: "PATCH",
      url: `/api/v1/todos/${seed.id}`,
      payload: { dueDate: null },
    });
    expect(patch.statusCode).toBe(200);
    expect((patch.json() as Todo).dueDate).toBeNull();

    const list = await app.inject({ method: "GET", url: "/api/v1/todos" });
    const rows = list.json() as Todo[];
    expect(rows.find((t) => t.id === seed.id)?.dueDate).toBeNull();
  });

  it("PATCH with malformed dueDate returns 400 VALIDATION_ERROR on dueDate", async () => {
    const seed: Todo = {
      id: "00000000-0000-4000-8000-0000000000b3",
      description: "x",
      completed: false,
      createdAt: "2026-04-21T10:00:00.000Z",
      dueDate: null,
    };
    app = await build(createFakeRepo({ seed: [seed] }));
    const res = await app.inject({
      method: "PATCH",
      url: `/api/v1/todos/${seed.id}`,
      payload: { dueDate: "not-a-date" },
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as {
      error: { code: string; details?: { field?: string } };
    };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details?.field).toBe("dueDate");
  });
});

// T053 (US3): contract tests for DELETE /api/v1/todos/:id. Verifies:
//   - existing id → 204 No Content with an empty body
//   - the deleted row is absent from a subsequent GET /api/v1/todos
//   - unknown id → 404 NOT_FOUND with the structured error envelope
describe("DELETE /api/v1/todos/:id", () => {
  let app: FastifyInstance;

  const seedTodo: Todo = {
    id: "00000000-0000-4000-8000-0000000000d1",
    description: "Delete me",
    completed: false,
    createdAt: "2026-04-21T10:00:00.000Z",
    dueDate: null,
  };

  afterEach(async () => {
    await app.close();
  });

  it("returns 204 with no body for an existing id", async () => {
    app = await build(createFakeRepo({ seed: [seedTodo] }));
    const res = await app.inject({
      method: "DELETE",
      url: `/api/v1/todos/${seedTodo.id}`,
    });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe("");
  });

  it("removes the row so a subsequent GET returns the list without it", async () => {
    const other: Todo = {
      id: "00000000-0000-4000-8000-0000000000d2",
      description: "Keep me",
      completed: false,
      createdAt: "2026-04-21T09:00:00.000Z",
      dueDate: null,
    };
    app = await build(createFakeRepo({ seed: [seedTodo, other] }));

    const del = await app.inject({
      method: "DELETE",
      url: `/api/v1/todos/${seedTodo.id}`,
    });
    expect(del.statusCode).toBe(204);

    const list = await app.inject({ method: "GET", url: "/api/v1/todos" });
    expect(list.statusCode).toBe(200);
    const rows = list.json() as Todo[];
    expect(rows.map((t) => t.id)).toEqual([other.id]);
  });

  it("returns 404 NOT_FOUND for an unknown id", async () => {
    app = await build(createFakeRepo({ seed: [seedTodo] }));
    const res = await app.inject({
      method: "DELETE",
      url: "/api/v1/todos/00000000-0000-4000-8000-0000000000ff",
    });
    expect(res.statusCode).toBe(404);
    const body = res.json() as { error: { code: string } };
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("rejects a non-UUID id with 400 VALIDATION_ERROR (param format)", async () => {
    app = await build(createFakeRepo({ seed: [seedTodo] }));
    const res = await app.inject({
      method: "DELETE",
      url: "/api/v1/todos/not-a-uuid",
    });
    expect(res.statusCode).toBe(400);
    const body = res.json() as { error: { code: string } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
  });
});
