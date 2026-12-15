export function WorkspaceSkeleton() {
  return (
    <div className="flex flex-col gap-5 animate-pulse" aria-hidden="true">
      <div className="h-24 rounded-2xl bg-light-surface-subtle" />
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-24 rounded-2xl bg-light-surface-subtle"
          />
        ))}
      </div>
      <div className="h-72 rounded-2xl bg-light-surface-subtle" />
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="h-56 rounded-2xl bg-light-surface-subtle" />
        <div className="h-56 rounded-2xl bg-light-surface-subtle" />
      </div>
    </div>
  );
}

export function WorkspaceError({
  title,
  message,
  onRetry,
  onBack,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  onBack?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center">
      <span
        className="material-symbols-outlined text-[34px] text-secondary-text"
        aria-hidden="true"
      >
        lock
      </span>
      <h2 className="mt-2 font-title-md text-primary-text">{title}</h2>
      <p className="mx-auto mt-1 max-w-md font-body-sm text-secondary-text">
        {message}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
          >
            Retry
          </button>
        )}
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
          >
            Back to Community
          </button>
        )}
      </div>
    </div>
  );
}

export function WorkspaceEmpty({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: string;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-light-surface p-10 text-center flex flex-col items-center gap-2">
      <span
        className="material-symbols-outlined text-[30px] text-secondary-text"
        aria-hidden="true"
      >
        {icon}
      </span>
      <h3 className="font-title-md text-primary-text">{title}</h3>
      <p className="max-w-md font-body-sm text-secondary-text">{body}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 rounded-full bg-dark-card px-4 py-1.5 font-body-sm text-white"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
