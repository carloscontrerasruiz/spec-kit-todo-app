import type { ChangeEvent } from "react";

export interface DueDateFieldProps {
  id: string;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

// US4 (T047): a thin wrapper around <input type="date"> with a "clear"
// button. The native input handles locale-aware rendering, keyboard
// input, and accessibility per research.md §13. Values are always the
// canonical YYYY-MM-DD string the API expects (or null when cleared).
export function DueDateField({
  id,
  label,
  value,
  onChange,
  disabled,
}: DueDateFieldProps): JSX.Element {
  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    const next = event.target.value;
    onChange(next === "" ? null : next);
  }

  function handleClear(): void {
    onChange(null);
  }

  return (
    <div className="due-date-field">
      <label htmlFor={id} className="due-date-field__label">
        {label}
      </label>
      <div className="due-date-field__row">
        <input
          id={id}
          type="date"
          className="due-date-field__input"
          value={value ?? ""}
          onChange={handleChange}
          disabled={disabled === true}
        />
        <button
          type="button"
          className="due-date-field__clear"
          onClick={handleClear}
          disabled={disabled === true || value === null}
          aria-label={`Clear ${label.toLowerCase()}`}
        >
          Clear
        </button>
      </div>
    </div>
  );
}

export default DueDateField;
