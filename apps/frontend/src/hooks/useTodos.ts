import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  create as apiCreate,
  list as apiList,
  remove as apiRemove,
  setDueDate as apiSetDueDate,
  toggle as apiToggle,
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
  create: (description: string, dueDate?: string | null) => Promise<void>;
  toggleComplete: (id: string, completed: boolean) => Promise<void>;
  setDueDate: (id: string, dueDate: string | null) => Promise<void>;
  remove: (id: string) => Promise<void>;
  // Clears the inline error surface after the user has acknowledged an
  // optimistic-rollback failure (create / toggle / setDueDate / remove)
  // without requiring another round-trip. Useful for FR-013 / SC-006
  // dismissibility.
  clearError: () => void;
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

  // Mirror of `state` kept in a ref so synchronous callbacks (e.g. the
  // optimistic mutators below) can read the latest list without waiting for
  // React to flush a re-render. Updated after every safeSet().
  const stateRef = useRef<UseTodosState>(state);
  stateRef.current = state;

  // Tracks ids with an in-flight or completed `remove` call. Concurrent
  // toggleComplete / setDueDate calls check this set before applying
  // optimistic updates, server echoes, or error surfaces — "delete wins
  // over in-flight toggle" per spec.md §Edge Cases.
  //
  // Lifecycle: an id is added the moment `remove` begins and stays in the
  // set when the delete succeeds (row is permanently gone). On rollback
  // (server failure), the id is removed so subsequent toggles can proceed.
  const pendingRemovalsRef = useRef<Set<string>>(new Set());

  const safeSet = useCallback(
    (updater: (prev: UseTodosState) => UseTodosState) => {
      if (!mounted.current) return;
      setState((prev) => {
        const next = updater(prev);
        stateRef.current = next;
        return next;
      });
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
    async (description: string, dueDate: string | null = null) => {
      const trimmed = description.trim();
      if (trimmed.length === 0) return;

      const tempId = nextTempId();
      const optimistic: Todo = {
        id: tempId,
        description: trimmed,
        completed: false,
        createdAt: new Date().toISOString(),
        dueDate,
      };

      safeSet((prev) => ({
        todos: [optimistic, ...prev.todos],
        status: "ready",
        error: null,
      }));

      try {
        const created = await apiCreate({ description: trimmed, dueDate });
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

  // T041 (US2) + T063 (Phase 7): optimistically flip `completed` on the
  // target row, then reconcile with the server echo on success and roll
  // back to the pre-action value on non-2xx per FR-014. When a concurrent
  // `remove` has claimed the same id, the toggle is a no-op — delete wins,
  // and any stale server response (success or failure) is ignored so the
  // user never sees a surfaced error for a row they just deleted.
  const toggleComplete = useCallback(
    async (id: string, completed: boolean) => {
      if (pendingRemovalsRef.current.has(id)) return;
      const target = stateRef.current.todos.find((t) => t.id === id);
      if (target === undefined) return;
      const previous = target.completed;

      safeSet((prev) => ({
        todos: prev.todos.map((t) =>
          t.id === id ? { ...t, completed } : t,
        ),
        status: "ready",
        error: null,
      }));

      try {
        const updated = await apiToggle(id, completed);
        if (pendingRemovalsRef.current.has(id)) return;
        safeSet((prev) => {
          if (!prev.todos.some((t) => t.id === id)) return prev;
          return {
            todos: prev.todos.map((t) => (t.id === id ? updated : t)),
            status: "ready",
            error: null,
          };
        });
      } catch (err) {
        const apiError = toApiError(err);
        if (pendingRemovalsRef.current.has(id)) return;
        safeSet((prev) => {
          if (!prev.todos.some((t) => t.id === id)) return prev;
          return {
            todos: prev.todos.map((t) =>
              t.id === id ? { ...t, completed: previous } : t,
            ),
            status: prev.status === "error" ? "error" : "ready",
            error: apiError,
          };
        });
        throw apiError;
      }
    },
    [safeSet],
  );

  // T051 (US4) + T063 (Phase 7): optimistically swap the dueDate on the
  // target row, then reconcile with the server echo on success and roll
  // back on non-2xx per FR-014. Accepts a YYYY-MM-DD string to set a date
  // or `null` to clear one; VALIDATION_ERROR messages (malformed /
  // non-existent day) surface through state.error per FR-024. Same
  // delete-wins guard as toggleComplete — a concurrent remove short-
  // circuits this call and ignores any late server response.
  const setDueDate = useCallback(
    async (id: string, dueDate: string | null) => {
      if (pendingRemovalsRef.current.has(id)) return;
      const target = stateRef.current.todos.find((t) => t.id === id);
      if (target === undefined) return;
      const previous = target.dueDate;

      safeSet((prev) => ({
        todos: prev.todos.map((t) => (t.id === id ? { ...t, dueDate } : t)),
        status: "ready",
        error: null,
      }));

      try {
        const updated = await apiSetDueDate(id, dueDate);
        if (pendingRemovalsRef.current.has(id)) return;
        safeSet((prev) => {
          if (!prev.todos.some((t) => t.id === id)) return prev;
          return {
            todos: prev.todos.map((t) => (t.id === id ? updated : t)),
            status: "ready",
            error: null,
          };
        });
      } catch (err) {
        const apiError = toApiError(err);
        if (pendingRemovalsRef.current.has(id)) return;
        safeSet((prev) => {
          if (!prev.todos.some((t) => t.id === id)) return prev;
          return {
            todos: prev.todos.map((t) =>
              t.id === id ? { ...t, dueDate: previous } : t,
            ),
            status: prev.status === "error" ? "error" : "ready",
            error: apiError,
          };
        });
        throw apiError;
      }
    },
    [safeSet],
  );

  // T058 (US3) + T063 (Phase 7): optimistic delete + rollback per FR-014.
  // The target row is removed from state synchronously so the UI updates
  // without waiting for the server round-trip. On non-2xx we restore the
  // row at its original index (preserving list order) and surface the
  // ApiError. When the optimistic list becomes empty, App.tsx's ready
  // branch falls through to EmptyState per US3 scenario 2. The id is
  // tracked in pendingRemovalsRef so concurrent toggleComplete /
  // setDueDate calls can short-circuit and ignore any late server
  // responses — delete wins.
  const remove = useCallback(
    async (id: string) => {
      if (pendingRemovalsRef.current.has(id)) return;
      const currentTodos = stateRef.current.todos;
      const index = currentTodos.findIndex((t) => t.id === id);
      if (index === -1) return;
      const previous = currentTodos[index]!;

      pendingRemovalsRef.current.add(id);
      safeSet((prev) => ({
        todos: prev.todos.filter((t) => t.id !== id),
        status: "ready",
        error: null,
      }));

      try {
        await apiRemove(id);
      } catch (err) {
        // Row is being restored — drop the pending marker so subsequent
        // concurrent actions on this id can resume normally.
        pendingRemovalsRef.current.delete(id);
        const apiError = toApiError(err);
        safeSet((prev) => {
          const next = [...prev.todos];
          const insertAt = Math.min(index, next.length);
          next.splice(insertAt, 0, previous);
          return {
            todos: next,
            status: prev.status === "error" ? "error" : "ready",
            error: apiError,
          };
        });
        throw apiError;
      }
    },
    [safeSet],
  );

  const clearError = useCallback(() => {
    safeSet((prev) =>
      prev.error === null
        ? prev
        : {
            ...prev,
            // Keep status: "error" iff the list is still empty (the initial
            // load failed and the user wants to dismiss the error without
            // retrying). Otherwise drop to "ready".
            status: prev.status === "error" && prev.todos.length === 0
              ? "error"
              : "ready",
            error: null,
          },
    );
  }, [safeSet]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  return {
    todos: state.todos,
    status: state.status,
    error: state.error,
    refetch,
    create,
    toggleComplete,
    setDueDate,
    remove,
    clearError,
  };
}
