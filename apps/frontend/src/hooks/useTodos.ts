import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  create as apiCreate,
  list as apiList,
  type Todo,
} from "../api/todos";

export type TodosStatus = "idle" | "loading" | "ready" | "error";

export interface UseTodosState {
  todos: Todo[];
  status: TodosStatus;
  error: ApiError | null;
}

export interface UseTodosResult extends UseTodosState {
  refetch: () => Promise<void>;
  create: (description: string) => Promise<void>;
}

function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  return new ApiError(
    "INTERNAL_ERROR",
    err instanceof Error ? err.message : "unknown error",
    0,
  );
}

let tempCounter = 0;
function nextTempId(): string {
  tempCounter += 1;
  return `temp-${Date.now()}-${tempCounter}`;
}

// US1 (T032): owns read state (via refetch) + optimistic create with
// rollback per FR-010 / FR-014 / SC-003. Later stories add toggleComplete
// (US2/T041), setDueDate (US4/T051), remove (US3/T058).
export function useTodos(): UseTodosResult {
  const [state, setState] = useState<UseTodosState>({
    todos: [],
    status: "idle",
    error: null,
  });

  // Guard against state updates after unmount (StrictMode double-invokes
  // effects in dev; rapid optimistic mutations could otherwise race).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const safeSet = useCallback(
    (updater: (prev: UseTodosState) => UseTodosState) => {
      if (!mounted.current) return;
      setState(updater);
    },
    [],
  );

  const refetch = useCallback(async () => {
    safeSet((prev) => ({ ...prev, status: "loading", error: null }));
    try {
      const todos = await apiList();
      safeSet(() => ({ todos, status: "ready", error: null }));
    } catch (err) {
      const apiError = toApiError(err);
      safeSet((prev) => ({ ...prev, status: "error", error: apiError }));
    }
  }, [safeSet]);

  const create = useCallback(
    async (description: string) => {
      const trimmed = description.trim();
      if (trimmed.length === 0) return;

      const tempId = nextTempId();
      const optimistic: Todo = {
        id: tempId,
        description: trimmed,
        completed: false,
        createdAt: new Date().toISOString(),
        dueDate: null,
      };

      safeSet((prev) => ({
        todos: [optimistic, ...prev.todos],
        status: "ready",
        error: null,
      }));

      try {
        const created = await apiCreate({ description: trimmed });
        safeSet((prev) => ({
          todos: prev.todos.map((t) => (t.id === tempId ? created : t)),
          status: "ready",
          error: null,
        }));
      } catch (err) {
        const apiError = toApiError(err);
        safeSet((prev) => ({
          todos: prev.todos.filter((t) => t.id !== tempId),
          status: prev.status === "error" ? "error" : "ready",
          error: apiError,
        }));
        throw apiError;
      }
    },
    [safeSet],
  );

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return {
    todos: state.todos,
    status: state.status,
    error: state.error,
    refetch,
    create,
  };
}
