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

  // T041 (US2): optimistically flip `completed` on the target row, then
  // reconcile with the server echo on success and roll back to the
  // pre-action value on non-2xx per FR-014.
  const toggleComplete = useCallback(
    async (id: string, completed: boolean) => {
      const target = stateRef.current.todos.find((t) => t.id === id);
      if (target === undefined) {
        // Target row not found (e.g. removed by a concurrent action). Nothing
        // to do — skip the network call.
        return;
      }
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
        safeSet((prev) => ({
          todos: prev.todos.map((t) => (t.id === id ? updated : t)),
          status: "ready",
          error: null,
        }));
      } catch (err) {
        const apiError = toApiError(err);
        safeSet((prev) => ({
          todos: prev.todos.map((t) =>
            t.id === id ? { ...t, completed: previous } : t,
          ),
          status: prev.status === "error" ? "error" : "ready",
          error: apiError,
        }));
        throw apiError;
      }
    },
    [safeSet],
  );

  // T051 (US4): optimistically swap the dueDate on the target row, then
  // reconcile with the server echo on success and roll back on non-2xx
  // per FR-014. Accepts a YYYY-MM-DD string to set a date or `null` to
  // clear one; VALIDATION_ERROR messages (malformed / non-existent day)
  // surface through state.error per FR-024.
  const setDueDate = useCallback(
    async (id: string, dueDate: string | null) => {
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
        safeSet((prev) => ({
          todos: prev.todos.map((t) => (t.id === id ? updated : t)),
          status: "ready",
          error: null,
        }));
      } catch (err) {
        const apiError = toApiError(err);
        safeSet((prev) => ({
          todos: prev.todos.map((t) =>
            t.id === id ? { ...t, dueDate: previous } : t,
          ),
          status: prev.status === "error" ? "error" : "ready",
          error: apiError,
        }));
        throw apiError;
      }
    },
    [safeSet],
  );

  // T058 (US3): optimistic delete + rollback per FR-014. The target row
  // is removed from state synchronously so the UI updates without waiting
  // for the server round-trip. On non-2xx we restore the row at its
  // original index (preserving list order) and surface the ApiError.
  // When the optimistic list becomes empty, App.tsx's ready branch falls
  // through to EmptyState per US3 scenario 2.
  const remove = useCallback(
    async (id: string) => {
      const currentTodos = stateRef.current.todos;
      const index = currentTodos.findIndex((t) => t.id === id);
      if (index === -1) return;
      const previous = currentTodos[index]!;

      safeSet((prev) => ({
        todos: prev.todos.filter((t) => t.id !== id),
        status: "ready",
        error: null,
      }));

      try {
        await apiRemove(id);
      } catch (err) {
        const apiError = toApiError(err);
        safeSet((prev) => {
          // Re-insert at the original index when possible; fall back to
          // append if the list has since shifted.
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
  };
}
