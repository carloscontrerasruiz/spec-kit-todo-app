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

// T025: Request schema for POST /api/v1/todos (US1 v1.0).
// `dueDate` is added by US4 (T044) — omitted here on purpose.
export const createTodoRequestSchema = {
  $id: "CreateTodoRequest",
  type: "object",
  additionalProperties: false,
  required: ["description"],
  properties: {
    description: { type: "string", minLength: 1, maxLength: 500 },
  },
} as const;

// T036: Request schema for PATCH /api/v1/todos/:id (US2 v1.0).
// Only `completed` is mutable in v1.0; US4 (T044) adds `dueDate`.
// `minProperties: 1` rejects empty bodies per the contract's requirement
// that the update body include at least one mutable field.
export const updateTodoRequestSchema = {
  $id: "UpdateTodoRequest",
  type: "object",
  additionalProperties: false,
  minProperties: 1,
  properties: {
    completed: { type: "boolean" },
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
