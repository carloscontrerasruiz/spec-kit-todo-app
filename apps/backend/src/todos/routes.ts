import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import type { TodoRepository } from "./repository.js";

export interface TodosRouteOptions {
  repository: TodoRepository;
}

// Empty plugin — user-story phases register concrete routes here:
//   US1 (T027): GET /, POST /
//   US2 (T038): PATCH /:id
//   US4 (T046): extends POST / and PATCH /:id with dueDate
//   US3 (T055): DELETE /:id
const todosRoutes: FastifyPluginAsync<TodosRouteOptions> = async (
  app: FastifyInstance,
  _opts: TodosRouteOptions,
): Promise<void> => {
  void app;
  void _opts;
};

export default todosRoutes;
