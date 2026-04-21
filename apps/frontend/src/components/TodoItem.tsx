import { useEffect, useId, useRef, useState } from "react";
import type { Todo } from "../api/todos";
import { DueDateField } from "./DueDateField";

export interface TodoItemProps {
  todo: Todo;
  onToggleComplete?: (id: string, completed: boolean) => void | Promise<void>;
  onSetDueDate?: (id: string, dueDate: string | null) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
  disabled?: boolean;
}

// Formats a YYYY-MM-DD string as a user-facing locale date. Parsing in
// UTC avoids off-by-one rendering that comes from the browser localizing
// "2026-04-30" as midnight-local (which can print the previous day in
// negative-UTC offsets).
function formatDueDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return value;
  const date = new Date(
    Date.UTC(
      Number.parseInt(match[1]!, 10),
      Number.parseInt(match[2]!, 10) - 1,
      Number.parseInt(match[3]!, 10),
    ),
  );
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

// US1 (T029): description + createdAt. US2 (T039): accessible completion
// toggle + "completed" visual style per FR-008. US4 (T049): render the
// dueDate (when set) and an inline edit affordance that opens a
// DueDateField for change/clear. US3 (T056) adds the delete control
// (no confirmation dialog per spec.md §Assumptions).
export function TodoItem({
  todo,
  onToggleComplete,
  onSetDueDate,
  onDelete,
  disabled,
}: TodoItemProps): JSX.Element {
  const toggleId = useId();
  const dueDateId = `${toggleId}-due-date`;
  const [editing, setEditing] = useState(false);
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);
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

  async function handleDueDateChange(next: string | null): Promise<void> {
    if (onSetDueDate === undefined) return;
    if (next === todo.dueDate) {
      setEditing(false);
      return;
    }
    await onSetDueDate(todo.id, next);
    setEditing(false);
  }

  const canEditDueDate = onSetDueDate !== undefined && disabled !== true;
  const canDelete = onDelete !== undefined && disabled !== true;

  function handleDelete(): void {
    if (onDelete === undefined) return;
    void onDelete(todo.id);
  }

  // Focus the date input on open and return focus to the trigger on close
  // so keyboard-only users don't lose their place in the list per WCAG
  // 2.4.3 (Focus Order).
  useEffect(() => {
    if (editing) {
      const input = document.getElementById(dueDateId);
      if (input instanceof HTMLInputElement) input.focus();
    } else if (editTriggerRef.current !== null) {
      // Only move focus back to the trigger if focus is not already on
      // another interactive element (avoid hijacking tab flow).
      if (document.activeElement === document.body) {
        editTriggerRef.current.focus();
      }
    }
  }, [editing, dueDateId]);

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
        {canDelete ? (
          <button
            type="button"
            className="todo-item__delete"
            aria-label={`Delete todo: ${todo.description}`}
            onClick={handleDelete}
          >
            Delete
          </button>
        ) : null}
      </div>
      <div className="todo-item__meta">
        <time
          className="todo-item__created"
          dateTime={todo.createdAt}
          title={todo.createdAt}
        >
          {createdDisplay}
        </time>
        {editing && canEditDueDate ? (
          <DueDateField
            id={dueDateId}
            label="Due date"
            value={todo.dueDate}
            onChange={(next) => void handleDueDateChange(next)}
          />
        ) : (
          <div className="todo-item__due-date">
            {todo.dueDate !== null ? (
              <time
                className="todo-item__due-date-value"
                dateTime={todo.dueDate}
              >
                Due {formatDueDate(todo.dueDate)}
              </time>
            ) : (
              <span className="todo-item__due-date-empty">No due date</span>
            )}
            {canEditDueDate ? (
              <button
                ref={editTriggerRef}
                type="button"
                className="todo-item__due-date-edit"
                aria-label={
                  todo.dueDate !== null
                    ? `Change due date for ${todo.description}`
                    : `Set due date for ${todo.description}`
                }
                onClick={() => setEditing(true)}
              >
                {todo.dueDate !== null ? "Change" : "Set due date"}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </li>
  );
}

export default TodoItem;
