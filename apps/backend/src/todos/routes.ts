import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import type { TodoRepository } from "./repository.js";
import { createTodoRequestSchema } from "./schemas.js";

export interface TodosRouteOptions {
  repository: TodoRepository;
}

interface CreateTodoBody {
  description: string;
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
      const created = await repository.create({
        description: req.body.description,
      });
      reply
        .code(201)
        .header("location", `/api/v1/todos/${created.id}`);
      return created;
    },
  );
};

export default todosRoutes;
