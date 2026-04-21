import { useCallback, useEffect, useState } from "react";
import { ApiError, type Todo } from "../api/todos";

export type TodosStatus = "idle" | "loading" | "ready" | "error";

export interface UseTodosState {
  todos: Todo[];
  status: TodosStatus;
  error: ApiError | null;
}

export interface UseTodosResult extends UseTodosState {
  refetch: () => Promise<void>;
}

// Skeleton owning the read-side state + refetch. User-story phases add
// mutation methods (create in US1/T032, toggleComplete in US2/T041,
// setDueDate in US4/T051, remove in US3/T058) by extending this module.
export function useTodos(): UseTodosResult {
  const [state, setState] = useState<UseTodosState>({
    todos: [],
    status: "idle",
    error: null,
  });

  const refetch = useCallback(async () => {
    setState((prev) => ({ ...prev, status: "loading", error: null }));
    try {
      // NOTE: the concrete list() API wrapper is introduced by US1 (T028).
      // Until then, the foundational shell simply reports an empty list so
      // EmptyState can render end-to-end for manual verification of Phase 2.
      setState({ todos: [], status: "ready", error: null });
    } catch (err) {
      const apiError =
        err instanceof ApiError
          ? err
          : new ApiError(
              "INTERNAL_ERROR",
              err instanceof Error ? err.message : "unknown error",
              0,
            );
      setState((prev) => ({ ...prev, status: "error", error: apiError }));
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return {
    todos: state.todos,
    status: state.status,
    error: state.error,
    refetch,
  };
}
