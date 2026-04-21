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

// T028 (US1): Typed wrappers for GET / POST /api/v1/todos.
// US4 (T050) extends create() to accept dueDate, US2/US4 add toggle() +
// setDueDate(), and US3 adds remove().
export interface CreateTodoInput {
  description: string;
}

export async function list(): Promise<Todo[]> {
  return request<Todo[]>("/todos");
}

export async function create(input: CreateTodoInput): Promise<Todo> {
  return request<Todo>("/todos", {
    method: "POST",
    body: JSON.stringify({ description: input.description }),
  });
}

// T040 (US2): PATCH /api/v1/todos/:id with { completed }. US4 (T050) adds
// setDueDate(id, dueDate) against the same endpoint.
export async function toggle(id: string, completed: boolean): Promise<Todo> {
  return request<Todo>(`/todos/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ completed }),
  });
}
