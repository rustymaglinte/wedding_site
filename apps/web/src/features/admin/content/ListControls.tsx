/**
 * Move up / move down / remove buttons for an item in an editable list.
 * Buttons (rather than drag-and-drop) work with keyboards and screen readers.
 */
export function ListControls({
  index,
  count,
  label,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  /** e.g. "event 2", used in the buttons' accessible names */
  label: string;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
}) {
  const btn =
    'grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm text-muted hover:bg-panel hover:text-ink disabled:invisible';
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className={btn}
        disabled={index === 0}
        onClick={() => onMove(index, index - 1)}
      >
        <span aria-hidden="true">↑</span>
        <span className="sr-only">Move {label} up</span>
      </button>
      <button
        type="button"
        className={btn}
        disabled={index === count - 1}
        onClick={() => onMove(index, index + 1)}
      >
        <span aria-hidden="true">↓</span>
        <span className="sr-only">Move {label} down</span>
      </button>
      <button type="button" className={`${btn} text-danger hover:text-danger`} onClick={onRemove}>
        Remove<span className="sr-only"> {label}</span>
      </button>
    </div>
  );
}

/** Save bar shown at the bottom of each section editor. */
export function SaveBar({
  dirty,
  pending,
  saved,
  error,
}: {
  dirty: boolean;
  pending: boolean;
  saved: boolean;
  error: string | null;
}) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-end gap-4 border-t border-frame pt-5">
      {error && (
        <p role="alert" className="mr-auto text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      {saved && !dirty && (
        <p role="status" className="text-sm text-emerald-700">
          Saved. The site is updated.
        </p>
      )}
      {dirty && !pending && <p className="text-sm text-muted">Unsaved changes</p>}
      <button
        type="submit"
        disabled={!dirty || pending}
        className="inline-flex h-10 items-center rounded-xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-ink/80 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}
