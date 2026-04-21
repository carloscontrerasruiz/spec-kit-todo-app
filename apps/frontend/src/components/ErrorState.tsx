import type { ApiError } from "../api/todos";

export interface ErrorStateProps {
  error: ApiError | null;
  onRetry: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps): JSX.Element {
  const message =
    error?.message ?? "Something went wrong. Please try again.";
  return (
    <div className="state state--error" role="alert">
      <h2 className="state__title">We couldn&rsquo;t load your todos</h2>
      <p className="state__body">{message}</p>
      <button type="button" className="state__retry" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
