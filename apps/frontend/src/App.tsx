import { EmptyState } from "./components/EmptyState";
import { ErrorState } from "./components/ErrorState";
import { LoadingState } from "./components/LoadingState";
import { useTodos } from "./hooks/useTodos";

export function App(): JSX.Element {
  const { todos, status, error, refetch } = useTodos();

  let body: JSX.Element;
  if (status === "loading" || status === "idle") {
    body = <LoadingState />;
  } else if (status === "error") {
    body = <ErrorState error={error} onRetry={() => void refetch()} />;
  } else if (todos.length === 0) {
    body = <EmptyState />;
  } else {
    // List area is filled by US1 (T033) — until then, `ready` with a
    // non-empty list is unreachable in the foundational shell.
    body = (
      <ul className="todo-list" aria-label="Todos">
        {todos.map((todo) => (
          <li key={todo.id} className="todo-list__item">
            {todo.description}
          </li>
        ))}
      </ul>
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
