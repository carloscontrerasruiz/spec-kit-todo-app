import Fastify, { type FastifyInstance, type FastifyError } from "fastify";
import cors from "@fastify/cors";
import { loadConfig, type Config } from "./config.js";
import { AppError, type ErrorCode, statusForCode } from "./errors.js";
import { bootstrapDb } from "./db/bootstrap.js";
import { getPool } from "./db/pool.js";
import { createTodoRepository, type TodoRepository } from "./todos/repository.js";
import todosRoutes from "./todos/routes.js";
import {
  createTodoRequestSchema,
  errorResponseSchema,
  todoResponseSchema,
  todoListResponseSchema,
  updateTodoRequestSchema,
} from "./todos/schemas.js";

export interface BuildAppOptions {
  config?: Config;
  skipDbBootstrap?: boolean;
  repository?: TodoRepository;
}

export async function buildApp(
  options: BuildAppOptions = {},
): Promise<FastifyInstance> {
  const config = options.config ?? loadConfig();

  const app = Fastify({
    logger: { level: config.LOG_LEVEL },
    // Fastify's default Ajv silently strips unknown props
    // (`removeAdditional: true`). Our contract (OpenAPI
    // `additionalProperties: false`) treats unknown props as a
    // validation failure — flip removeAdditional off so Ajv reports them.
    ajv: {
      customOptions: {
        removeAdditional: false,
        coerceTypes: false,
        useDefaults: true,
        allErrors: false,
      },
    },
  });

  app.addSchema(todoResponseSchema);
  app.addSchema(todoListResponseSchema);
  app.addSchema(createTodoRequestSchema);
  app.addSchema(updateTodoRequestSchema);
  app.addSchema(errorResponseSchema);

  await app.register(cors, {
    origin: config.CORS_ORIGIN,
  });

  app.setErrorHandler((error: FastifyError, _req, reply) => {
    // Ajv validation errors arrive with a `validation` array. Map to our
    // VALIDATION_ERROR shape with the offending field in details.field.
    if (Array.isArray(error.validation) && error.validation.length > 0) {
      const first = error.validation[0]!;
      const path =
        typeof first.instancePath === "string" && first.instancePath !== ""
          ? first.instancePath.replace(/^\//, "")
          : typeof (first.params as { missingProperty?: string }).missingProperty ===
              "string"
            ? (first.params as { missingProperty?: string }).missingProperty!
            : undefined;
      const appErr = new AppError(
        "VALIDATION_ERROR",
        error.message,
        path !== undefined ? { field: path } : undefined,
      );
      reply.status(appErr.statusCode).send(envelope(appErr));
      return;
    }

    if (error instanceof AppError) {
      reply.status(error.statusCode).send(envelope(error));
      return;
    }

    // Unknown error → INTERNAL_ERROR (do not leak internals to the client).
    app.log.error({ err: error }, "unhandled error");
    const appErr = new AppError("INTERNAL_ERROR", "something went wrong");
    reply.status(appErr.statusCode).send(envelope(appErr));
  });

  app.setNotFoundHandler((_req, reply) => {
    const appErr = new AppError("NOT_FOUND", "route not found");
    reply.status(appErr.statusCode).send(envelope(appErr));
  });

  // T012: liveness probe.
  app.get(
    "/api/v1/health",
    {
      schema: {
        response: {
          200: {
            type: "object",
            additionalProperties: false,
            required: ["status"],
            properties: {
              status: { type: "string", enum: ["ok"] },
              uptimeSeconds: { type: "number", minimum: 0 },
            },
          },
        },
      },
    },
    async () => ({
      status: "ok" as const,
      uptimeSeconds: process.uptime(),
    }),
  );

  let repository: TodoRepository;
  if (options.repository !== undefined) {
    repository = options.repository;
  } else {
    const pool = getPool(config);
    if (options.skipDbBootstrap !== true) {
      await bootstrapDb(pool);
    }
    repository = createTodoRepository(pool);
  }

  await app.register(todosRoutes, {
    prefix: "/api/v1/todos",
    repository,
  });

  return app;
}

function envelope(err: AppError) {
  const payload: {
    error: { code: ErrorCode; message: string; details?: Record<string, unknown> };
  } = {
    error: { code: err.code, message: err.message },
  };
  if (err.details !== undefined) payload.error.details = err.details;
  return payload;
}

// Only start listening when run directly (i.e., `node dist/server.js` or
// `tsx src/server.ts`). Test suites import buildApp without invoking listen.
const isEntrypoint =
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("/server.ts") === true ||
  process.argv[1]?.endsWith("/server.js") === true;

if (isEntrypoint) {
  const config = loadConfig();
  buildApp({ config })
    .then((app) => app.listen({ port: config.PORT, host: "0.0.0.0" }))
    .catch((err: unknown) => {
      // eslint-disable-next-line no-console
      console.error("fatal: failed to start server", err);
      process.exit(1);
    });
}

// statusForCode is re-exported so tests can assert response codes without
// depending on the AppError internals.
export { statusForCode };
