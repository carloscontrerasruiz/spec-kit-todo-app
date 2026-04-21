import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import { AppError } from "../errors.js";
import type { TodoRepository } from "./repository.js";
import {
  createTodoRequestSchema,
  updateTodoRequestSchema,
} from "./schemas.js";

export interface TodosRouteOptions {
  repository: TodoRepository;
}

interface CreateTodoBody {
  description: string;
  dueDate?: string | null;
}

interface UpdateTodoBody {
  completed?: boolean;
  dueDate?: string | null;
}

interface TodoIdParams {
  id: string;
}

// The schema pattern ^\d{4}-\d{2}-\d{2}$ admits well-formed strings that
// are NOT real calendar days (e.g. 2026-02-30, 2026-13-01). This helper
// rejects those in the route layer so the contract's VALIDATION_ERROR is
// surfaced consistently across both the real Postgres-backed repo (where
// the DB would also reject via SQLSTATE 22007/22008) and in-memory test
// doubles. Throws AppError(VALIDATION_ERROR, { field: 'dueDate' }) on
// bad input; returns silently otherwise.
function assertValidCalendarDate(value: string | null | undefined): void {
  if (value === null || value === undefined) return;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return; // Ajv already rejects non-matching strings
  const year = Number.parseInt(match[1]!, 10);
  const month = Number.parseInt(match[2]!, 10);
  const day = Number.parseInt(match[3]!, 10);
  const date = new Date(Date.UTC(year, month - 1, day));
  const roundTrips =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  if (!roundTrips) {
    throw new AppError(
      "VALIDATION_ERROR",
      "dueDate is not a valid calendar date",
      { field: "dueDate" },
    );
  }
}

// Routes for /api/v1/todos. Phase 3 (US1) wires up GET + POST here; later
// phases append PATCH (US2/T038, US4/T046) and DELETE (US3/T055).
const todosRoutes: FastifyPluginAsync<TodosRouteOptions> = async (
  app: FastifyInstance,
  opts: TodosRouteOptions,
): Promise<void> => {
  const { repository } = opts;

  app.get(
    "/",
    {
      schema: {
        response: {
          200: { $ref: "TodoList#" },
          500: { $ref: "Error#" },
        },
      },
    },
    async () => {
      return repository.list();
    },
  );

  app.post<{ Body: CreateTodoBody }>(
    "/",
    {
      schema: {
        // Inline body schema: using the `$ref` form caused Fastify's Ajv
        // instance to skip `additionalProperties: false` enforcement for
        // the POST body. Inlining matches the shared schema identically.
        body: createTodoRequestSchema,
        response: {
          201: { $ref: "Todo#" },
          400: { $ref: "Error#" },
          500: { $ref: "Error#" },
        },
      },
    },
    async (req, reply) => {
      assertValidCalendarDate(req.body.dueDate);
      const created = await repository.create({
        description: req.body.description,
        ...(req.body.dueDate !== undefined
          ? { dueDate: req.body.dueDate }
          : {}),
      });
      reply
        .code(201)
        .header("location", `/api/v1/todos/${created.id}`);
      return created;
    },
  );

  app.delete<{ Params: TodoIdParams }>(
    "/:id",
    {
      schema: {
        params: {
          type: "object",
          additionalProperties: false,
          required: ["id"],
          properties: {
            id: { type: "string", format: "uuid" },
          },
        },
        response: {
          204: { type: "null" },
          400: { $ref: "Error#" },
          404: { $ref: "Error#" },
          500: { $ref: "Error#" },
        },
      },
    },
    async (req, reply) => {
      await repository.remove(req.params.id);
      reply.code(204);
      return null;
    },
  );

  app.patch<{ Body: UpdateTodoBody; Params: TodoIdParams }>(
    "/:id",
    {
      schema: {
        params: {
          type: "object",
          additionalProperties: false,
          required: ["id"],
          properties: {
            id: { type: "string", format: "uuid" },
          },
        },
        // Inline body schema for the same Ajv additionalProperties reason
        // as POST above — keeps minProperties:1 + extraneous-field rejection
        // honest.
        body: updateTodoRequestSchema,
        response: {
          200: { $ref: "Todo#" },
          400: { $ref: "Error#" },
          404: { $ref: "Error#" },
          500: { $ref: "Error#" },
        },
      },
    },
    async (req) => {
      assertValidCalendarDate(req.body.dueDate);
      const patch: { completed?: boolean; dueDate?: string | null } = {};
      if (req.body.completed !== undefined) {
        patch.completed = req.body.completed;
      }
      if (req.body.dueDate !== undefined) {
        patch.dueDate = req.body.dueDate;
      }
      return repository.update(req.params.id, patch);
    },
  );
};

export default todosRoutes;
