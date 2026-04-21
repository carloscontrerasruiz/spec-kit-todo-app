// Typed client scaffold for the /api/v1/todos contract. User-story phases
// extend this module with concrete wrappers (list/create in US1, toggle in
// US2, setDueDate in US4, remove in US3) — the shared request<T>() helper
// below is the only code path that touches fetch + error decoding.

export interface Todo {
  id: string;
  description: string;
  completed: boolean;
  createdAt: string;
  dueDate: string | null;
}

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "INTERNAL_ERROR"
  | "NETWORK_ERROR";

export class ApiError extends Error {
  public readonly code: ApiErrorCode;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: ApiErrorCode,
    message: string,
    status: number,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    if (details !== undefined) this.details = details;
  }
}

interface ErrorEnvelope {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

function getBaseUrl(): string {
  const base =
    (import.meta as ImportMeta & { env?: { VITE_API_BASE_URL?: string } })
      .env?.VITE_API_BASE_URL ?? "/api/v1";
  return base.replace(/\/$/, "");
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const url = `${getBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(url, { ...init, headers });
  } catch (err) {
    throw new ApiError(
      "NETWORK_ERROR",
      err instanceof Error ? err.message : "network request failed",
      0,
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }

  if (!res.ok) {
    let envelope: ErrorEnvelope | undefined;
    try {
      envelope = (await res.json()) as ErrorEnvelope;
    } catch {
      envelope = undefined;
    }
    const code = envelope?.error?.code ?? "INTERNAL_ERROR";
    const message = envelope?.error?.message ?? `request failed (${res.status})`;
    throw new ApiError(code, message, res.status, envelope?.error?.details);
  }

  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError(
      "INTERNAL_ERROR",
      "response was not valid JSON",
      res.status,
    );
  }
}

// T028 (US1) + T050 (US4): Typed wrappers for /api/v1/todos.
// create() accepts an optional dueDate (YYYY-MM-DD string or null).
export interface CreateTodoInput {
  description: string;
  dueDate?: string | null;
}

export async function list(): Promise<Todo[]> {
  return request<Todo[]>("/todos");
}

export async function create(input: CreateTodoInput): Promise<Todo> {
  const body: { description: string; dueDate?: string | null } = {
    description: input.description,
  };
  if (input.dueDate !== undefined) {
    body.dueDate = input.dueDate;
  }
  return request<Todo>("/todos", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// T040 (US2): PATCH /api/v1/todos/:id with { completed }.
export async function toggle(id: string, completed: boolean): Promise<Todo> {
  return request<Todo>(`/todos/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ completed }),
  });
}

// T050 (US4): PATCH /api/v1/todos/:id with { dueDate }. Send `null` to
// clear an existing due date; send a YYYY-MM-DD string to set one.
export async function setDueDate(
  id: string,
  dueDate: string | null,
): Promise<Todo> {
  return request<Todo>(`/todos/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ dueDate }),
  });
}

// T057 (US3): DELETE /api/v1/todos/:id. Server responds 204 with no body;
// the shared request<T>() helper returns undefined on 204 so the caller
// gets a clean void promise. Errors (404 / 500 / network) flow through
// the same ApiError channel as every other endpoint.
export async function remove(id: string): Promise<void> {
  await request<void>(`/todos/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
