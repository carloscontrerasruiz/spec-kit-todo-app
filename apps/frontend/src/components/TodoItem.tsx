import type { Todo } from "../api/todos";

export interface TodoItemProps {
  todo: Todo;
}

// US1 (T029): description + createdAt only. US2 (T039) adds the completion
// toggle + "completed" styling. US3 (T056) adds the delete control. US4
// (T049) renders dueDate and opens a DueDateField for inline edit.
export function TodoItem({ todo }: TodoItemProps): JSX.Element {
  const created = new Date(todo.createdAt);
  const createdDisplay = Number.isNaN(created.getTime())
    ? todo.createdAt
    : created.toLocaleString();
  return (
    <li className="todo-list__item todo-item" data-testid="todo-item">
      <div className="todo-item__description">{todo.description}</div>
      <time
        className="todo-item__created"
        dateTime={todo.createdAt}
        title={todo.createdAt}
      >
        {createdDisplay}
      </time>
    </li>
  );
}

export default TodoItem;
