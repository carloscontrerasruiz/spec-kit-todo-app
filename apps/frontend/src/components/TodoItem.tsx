import { useId } from "react";
import type { Todo } from "../api/todos";

export interface TodoItemProps {
  todo: Todo;
  onToggleComplete?: (id: string, completed: boolean) => void | Promise<void>;
  disabled?: boolean;
}

// US1 (T029): description + createdAt. US2 (T039): accessible completion
// toggle (checkbox + label) and the "completed" visual style when
// `completed === true` per FR-008. US3 (T056) adds the delete control.
// US4 (T049) renders dueDate and opens a DueDateField for inline edit.
export function TodoItem({
  todo,
  onToggleComplete,
  disabled,
}: TodoItemProps): JSX.Element {
  const toggleId = useId();
  const created = new Date(todo.createdAt);
  const createdDisplay = Number.isNaN(created.getTime())
    ? todo.createdAt
    : created.toLocaleString();

  const className = `todo-list__item todo-item${
    todo.completed ? " todo-item--completed" : ""
  }`;

  function handleChange(event: React.ChangeEvent<HTMLInputElement>): void {
    if (onToggleComplete === undefined) return;
    void onToggleComplete(todo.id, event.target.checked);
  }

  return (
    <li className={className} data-testid="todo-item">
      <div className="todo-item__row">
        <input
          id={toggleId}
          type="checkbox"
          className="todo-item__checkbox"
          checked={todo.completed}
          onChange={handleChange}
          disabled={disabled === true || onToggleComplete === undefined}
          aria-describedby={`${toggleId}-description`}
        />
        <label
          htmlFor={toggleId}
          id={`${toggleId}-description`}
          className="todo-item__description"
        >
          {todo.description}
        </label>
      </div>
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
