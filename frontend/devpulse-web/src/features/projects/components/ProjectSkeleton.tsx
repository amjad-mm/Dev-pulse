export function ProjectSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-2xl border border-border bg-light-surface p-5 flex flex-col gap-4 animate-pulse"
        >
          <div className="flex items-center justify-between">
            <div className="h-5 w-24 rounded-full bg-light-surface-subtle" />
            <div className="h-5 w-20 rounded-full bg-light-surface-subtle" />
          </div>
          <div className="h-5 w-3/4 rounded-full bg-light-surface-subtle" />
          <div className="flex flex-col gap-2">
            <div className="h-3 w-full rounded-full bg-light-surface-subtle" />
            <div className="h-3 w-5/6 rounded-full bg-light-surface-subtle" />
            <div className="h-3 w-2/3 rounded-full bg-light-surface-subtle" />
          </div>
          <div className="flex gap-1.5">
            <div className="h-5 w-14 rounded-full bg-light-surface-subtle" />
            <div className="h-5 w-16 rounded-full bg-light-surface-subtle" />
            <div className="h-5 w-12 rounded-full bg-light-surface-subtle" />
          </div>
          <div className="flex items-center justify-between border-t border-border pt-3">
            <div className="h-8 w-8 rounded-full bg-light-surface-subtle" />
            <div className="h-8 w-28 rounded-full bg-light-surface-subtle" />
          </div>
        </div>
      ))}
    </div>
  );
}
