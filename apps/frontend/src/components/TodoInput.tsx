import { useId, useState, type FormEvent } from "react";

export interface TodoInputProps {
  onCreate: (description: string) => Promise<void> | void;
  disabled?: boolean;
}

const MAX_LENGTH = 500;

// US1 (T031): a controlled description input + submit button. Submit is
// disabled when the trimmed value is empty (FR-002) and the 500-char cap
// (FR-016) is enforced client-side with a visible message. US4 (T048)
// embeds a DueDateField alongside the description input.
export function TodoInput({ onCreate, disabled }: TodoInputProps): JSX.Element {
  const inputId = useId();
  const [value, setValue] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const trimmed = value.trim();
  const tooLong = trimmed.length > MAX_LENGTH;
  const canSubmit = !submitting && !disabled && trimmed.length > 0 && !tooLong;

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await onCreate(trimmed);
      setValue("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="todo-input" onSubmit={handleSubmit} noValidate>
      <label htmlFor={inputId} className="todo-input__label">
        New todo
      </label>
      <div className="todo-input__row">
        <input
          id={inputId}
          type="text"
          className="todo-input__field"
          placeholder="What needs doing?"
          value={value}
          maxLength={MAX_LENGTH + 1}
          onChange={(e) => setValue(e.target.value)}
          disabled={submitting || disabled === true}
          aria-invalid={tooLong || undefined}
          aria-describedby={tooLong ? `${inputId}-error` : undefined}
        />
        <button
          type="submit"
          className="todo-input__submit"
          disabled={!canSubmit}
        >
          Add
        </button>
      </div>
      {tooLong ? (
        <p id={`${inputId}-error`} className="todo-input__error" role="alert">
          Description must be {MAX_LENGTH} characters or fewer.
        </p>
      ) : null}
    </form>
  );
}

export default TodoInput;
