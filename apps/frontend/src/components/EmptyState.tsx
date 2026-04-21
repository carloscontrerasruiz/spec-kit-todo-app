export function EmptyState(): JSX.Element {
  return (
    <div className="state state--empty" role="status">
      <h2 className="state__title">No todos yet</h2>
      <p className="state__body">
        Add your first todo above to get started.
      </p>
    </div>
  );
}
