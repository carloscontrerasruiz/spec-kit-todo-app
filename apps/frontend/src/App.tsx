import { EmptyState } from "./components/EmptyState";
import { ErrorState } from "./components/ErrorState";
import { LoadingState } from "./components/LoadingState";
import { TodoInput } from "./components/TodoInput";
import { TodoList } from "./components/TodoList";
import { useTodos } from "./hooks/useTodos";

export function App(): JSX.Element {
  const {
    todos,
    status,
    error,
    refetch,
    create,
    toggleComplete,
    setDueDate,
    remove,
    clearError,
  } = useTodos();

  // TodoInput is rendered in every ready/empty branch so users can add a
  // todo whether or not the list is populated. The loading/error branches
  // intentionally hide input until the initial fetch settles.
  async function handleCreate(
    description: string,
    dueDate: string | null,
  ): Promise<void> {
    try {
      await create(description, dueDate);
    } catch {
      // useTodos already surfaces the ApiError via state.error; swallow
      // here so TodoInput's finally{} re-enables its submit button.
    }
  }

  async function handleToggleComplete(
    id: string,
    completed: boolean,
  ): Promise<void> {
    try {
      await toggleComplete(id, completed);
    } catch {
      // useTodos surfaces the error through state.error and rolls the
      // optimistic flip back; swallow here so the checkbox change handler
      // doesn't produce an unhandled rejection in the console.
    }
  }

  async function handleSetDueDate(
    id: string,
    dueDate: string | null,
  ): Promise<void> {
    try {
      await setDueDate(id, dueDate);
    } catch {
      // useTodos rolls back + surfaces the ApiError via state.error.
    }
  }

  async function handleDelete(id: string): Promise<void> {
    try {
      await remove(id);
    } catch {
      // useTodos re-inserts the row and surfaces the ApiError via
      // state.error; swallow here so button onClick stays clean.
    }
  }

  let body: JSX.Element;
  if (status === "loading" || status === "idle") {
    body = <LoadingState />;
  } else if (status === "error" && todos.length === 0) {
    body = <ErrorState error={error} onRetry={() => void refetch()} />;
  } else {
    body = (
      <>
        <TodoInput onCreate={handleCreate} />
        {error !== null ? (
          <div className="app__error" role="alert">
            <p className="app__error-message">{error.message}</p>
            <button
              type="button"
              className="app__error-dismiss"
              aria-label="Dismiss error"
              onClick={clearError}
            >
              Dismiss
            </button>
          </div>
        ) : null}
        {todos.length === 0 ? (
          <EmptyState />
        ) : (
          <TodoList
            todos={todos}
            onToggleComplete={handleToggleComplete}
            onSetDueDate={handleSetDueDate}
            onDelete={handleDelete}
          />
        )}
      </>
    );
  }

  return (
    <main className="app">
      <header className="app__header">
        <h1 className="app__title">Todos</h1>
      </header>
      <section className="app__body">{body}</section>
    </main>
  );
}

export default App;
