export function LoadingState(): JSX.Element {
  return (
    <div className="state state--loading" role="status" aria-live="polite">
      <span className="state__spinner" aria-hidden="true" />
      <p className="state__body">Loading your todos&hellip;</p>
    </div>
  );
}
