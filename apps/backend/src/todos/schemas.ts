// Fastify JSON schemas (backed by Ajv) for the shared Todo response shape
// and the error envelope. Request schemas (CreateTodoRequest,
// UpdateTodoRequest) are added by their respective user-story phases.
//
// Mirrors specs/001-todo-app-mvp/contracts/openapi.yaml
// #/components/schemas/Todo and #/components/schemas/Error.

export const todoResponseSchema = {
  $id: "Todo",
  type: "object",
  additionalProperties: false,
  required: ["id", "description", "completed", "createdAt", "dueDate"],
  properties: {
    id: { type: "string", format: "uuid" },
    description: { type: "string", minLength: 1, maxLength: 500 },
    completed: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
    dueDate: {
      type: ["string", "null"],
      pattern: "^\\d{4}-\\d{2}-\\d{2}$",
    },
  },
} as const;

export const todoListResponseSchema = {
  $id: "TodoList",
  type: "array",
  items: { $ref: "Todo#" },
} as const;

// T025 + T044: Request schema for POST /api/v1/todos. `description` is
// required; `dueDate` is optional-nullable per US4 and mirrors
// CreateTodoRequest in openapi.yaml exactly. Note: the pattern only
// rejects malformed strings — non-existent calendar days (e.g.
// 2026-02-30) are rejected in the route layer (see routes.ts).
export const createTodoRequestSchema = {
  $id: "CreateTodoRequest",
  type: "object",
  additionalProperties: false,
  required: ["description"],
  properties: {
    description: { type: "string", minLength: 1, maxLength: 500 },
    dueDate: {
      type: ["string", "null"],
      pattern: "^\\d{4}-\\d{2}-\\d{2}$",
    },
  },
} as const;

// T036 + T044: Request schema for PATCH /api/v1/todos/:id. Must include
// at least one of `completed` or `dueDate` (minProperties: 1). Send
// `dueDate: null` to clear an existing date.
export const updateTodoRequestSchema = {
  $id: "UpdateTodoRequest",
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    completed: { type: "boolean" },
    dueDate: {
      type: ["string", "null"],
      pattern: "^\\d{4}-\\d{2}-\\d{2}$",
    },
  },
} as const;

export const errorResponseSchema = {
  $id: "Error",
  type: "object",
  additionalProperties: false,
  required: ["error"],
  properties: {
    error: {
      type: "object",
      additionalProperties: false,
      required: ["code", "message"],
      properties: {
        code: {
          type: "string",
          enum: ["VALIDATION_ERROR", "NOT_FOUND", "INTERNAL_ERROR"],
        },
        message: { type: "string" },
        details: {
          type: "object",
          additionalProperties: true,
        },
      },
    },
  },
} as const;
