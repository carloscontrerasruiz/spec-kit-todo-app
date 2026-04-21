import type { Todo } from "../api/todos";
import { TodoItem } from "./TodoItem";

export interface TodoListProps {
  todos: Todo[];
  onToggleComplete?: (id: string, completed: boolean) => void | Promise<void>;
  onSetDueDate?: (id: string, dueDate: string | null) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
}

export function TodoList({
  todos,
  onToggleComplete,
  onSetDueDate,
  onDelete,
}: TodoListProps): JSX.Element {
  return (
    <ul className="todo-list" aria-label="Todos">
      {todos.map((todo) => (
        <TodoItem
          key={todo.id}
          todo={todo}
          onToggleComplete={onToggleComplete}
          onSetDueDate={onSetDueDate}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}

export default TodoList;
