export function FeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4 animate-pulse"
        >
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-light-surface-subtle" />
            <div className="flex flex-col gap-1.5">
              <div className="h-3.5 w-32 rounded-full bg-light-surface-subtle" />
              <div className="h-3 w-24 rounded-full bg-light-surface-subtle" />
            </div>
          </div>
          <div className="h-4 w-3/4 rounded-full bg-light-surface-subtle" />
          <div className="flex flex-col gap-2">
            <div className="h-3 w-full rounded-full bg-light-surface-subtle" />
            <div className="h-3 w-5/6 rounded-full bg-light-surface-subtle" />
          </div>
          <div className="flex items-center justify-between border-t border-border pt-3">
            <div className="flex gap-4">
              <div className="h-3 w-14 rounded-full bg-light-surface-subtle" />
              <div className="h-3 w-20 rounded-full bg-light-surface-subtle" />
            </div>
            <div className="h-4 w-4 rounded bg-light-surface-subtle" />
          </div>
        </div>
      ))}
    </div>
  );
}
