export type TaskStatus = "all" | "pending" | "completed";

export interface TaskStatusFilterProps {
  value: TaskStatus;
  onChange: (value: TaskStatus) => void;
}

export function TaskStatusFilter({
  value,
  onChange,
}: TaskStatusFilterProps): JSX.Element {
  return (
    <div className="task-status-filter">
      <label className="task-status-filter__label" htmlFor="task-status-filter">
        Estado de tareas
      </label>
      <select
        className="task-status-filter__select"
        id="task-status-filter"
        value={value}
        onChange={(event) => onChange(event.target.value as TaskStatus)}
      >
        <option value="all">Todas</option>
        <option value="pending">Pendientes</option>
        <option value="completed">Completadas</option>
      </select>
    </div>
  );
}
