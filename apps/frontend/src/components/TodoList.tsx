import type { Todo } from "../api/todos";
import { TodoItem } from "./TodoItem";

export interface TodoListProps {
  todos: Todo[];
}

export function TodoList({ todos }: TodoListProps): JSX.Element {
  return (
    <ul className="todo-list" aria-label="Todos">
      {todos.map((todo) => (
        <TodoItem key={todo.id} todo={todo} />
      ))}
    </ul>
  );
}

export default TodoList;
