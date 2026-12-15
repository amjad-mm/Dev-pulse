function SkeletonBlock({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`lh-skeleton rounded-md ${className}`}
    />
  );
}

export function FeedSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Learning Hub questions"
      className="flex flex-col gap-3.5"
    >
      <span className="sr-only">Loading questions...</span>
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          aria-hidden="true"
          className="flex items-stretch gap-4 rounded-[18px] border border-[#e6e7f1] bg-white px-4 py-4 shadow-[0_2px_10px_-4px_rgba(17,18,22,0.05)] sm:px-5 sm:py-4.5"
        >
          <div className="flex w-10 shrink-0 flex-col items-center justify-center gap-2">
            <SkeletonBlock className="h-4 w-4 rounded" />
            <SkeletonBlock className="h-5 w-7 rounded" />
            <SkeletonBlock className="h-4 w-4 rounded" />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-5 w-14 rounded-full" />
                <SkeletonBlock className="h-5 w-20 rounded-full" />
              </div>
              <SkeletonBlock className="hidden h-6 w-20 rounded-full sm:block" />
            </div>
            <SkeletonBlock
              className={`h-5 ${item === 0 ? 'w-[78%]' : item === 1 ? 'w-[68%]' : 'w-[72%]'}`}
            />
            <div className="flex flex-col gap-1.5">
              <SkeletonBlock className="h-3.5 w-full" />
              <SkeletonBlock className="h-3.5 w-[62%]" />
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-6 w-6 rounded-full" />
                <SkeletonBlock className="h-3.5 w-24" />
                <SkeletonBlock className="hidden h-3.5 w-16 sm:block" />
              </div>
              <div className="flex items-center gap-2">
                <SkeletonBlock className="h-7 w-16 rounded-lg" />
                <SkeletonBlock className="h-7 w-7 rounded-lg" />
                <SkeletonBlock className="h-7 w-7 rounded-lg" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function RailSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-4 md:grid-cols-2 xl:grid-cols-1">
      <div className="lh-stats-card rounded-[18px] p-5 md:col-span-2 xl:col-span-1">
        <div className="h-4 w-36 rounded bg-white/15" />
        <div className="mt-4 grid grid-cols-3 gap-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="space-y-2">
              <div className="h-6 w-12 rounded bg-white/20" />
              <div className="h-3 w-14 rounded bg-white/12" />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-[18px] border border-[#e6e7f1] bg-white p-4">
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-4 w-32" />
          <SkeletonBlock className="h-3.5 w-14" />
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="flex items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-2.5">
                <SkeletonBlock className="h-7 w-7 rounded-lg" />
                <SkeletonBlock
                  className={`h-3.5 ${item % 2 === 0 ? 'w-28' : 'w-24'}`}
                />
              </div>
              <SkeletonBlock className="h-5 w-7 rounded-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-[18px] border border-[#e6e7f1] bg-white p-4">
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-3.5 w-14" />
        </div>
        <div className="mt-3 flex flex-col gap-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex items-start gap-2.5">
              <SkeletonBlock className="h-8 w-6 shrink-0 rounded" />
              <SkeletonBlock className="h-9 w-9 shrink-0 rounded-xl" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <SkeletonBlock
                  className={`h-3.5 ${item === 0 ? 'w-[92%]' : item === 1 ? 'w-[80%]' : 'w-[86%]'}`}
                />
                <SkeletonBlock className="h-3 w-20" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading question"
      className="mx-auto flex w-full max-w-4xl flex-col gap-4"
    >
      <span className="sr-only">Loading question...</span>
      <div aria-hidden="true" className="flex items-center justify-between gap-3">
        <SkeletonBlock className="h-9 w-36 rounded-full" />
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-9 w-20 rounded-full" />
          <SkeletonBlock className="h-9 w-24 rounded-full" />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="rounded-[20px] border border-[#e6e7f1] bg-white p-5 sm:p-7"
      >
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-5 w-16 rounded-full" />
          <SkeletonBlock className="h-5 w-20 rounded-full" />
          <SkeletonBlock className="h-5 w-24 rounded-full" />
        </div>
        <SkeletonBlock className="mt-4 h-7 w-[88%]" />
        <SkeletonBlock className="mt-2 h-7 w-[54%]" />
        <div className="mt-4 flex items-center gap-2.5 border-b border-[#eeeff6] pb-4">
          <SkeletonBlock className="h-8 w-8 rounded-full" />
          <SkeletonBlock className="h-3.5 w-28" />
          <SkeletonBlock className="h-3.5 w-36" />
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-[94%]" />
          <SkeletonBlock className="h-4 w-[86%]" />
          <SkeletonBlock className="h-4 w-[52%]" />
        </div>
        <SkeletonBlock className="mt-5 h-28 w-full rounded-xl" />
        <div className="mt-5 flex items-center justify-between border-t border-[#eeeff6] pt-4">
          <SkeletonBlock className="h-9 w-28 rounded-full" />
          <SkeletonBlock className="h-4 w-24" />
        </div>
      </div>
      <div aria-hidden="true" className="flex items-center justify-between">
        <SkeletonBlock className="h-5 w-24" />
        <SkeletonBlock className="h-3.5 w-44" />
      </div>
      <div
        aria-hidden="true"
        className="rounded-[18px] border border-[#e6e7f1] bg-white p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <SkeletonBlock className="h-8 w-8 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <SkeletonBlock className="h-3.5 w-28" />
            <SkeletonBlock className="h-3 w-40" />
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <SkeletonBlock className="h-4 w-full" />
          <SkeletonBlock className="h-4 w-[82%]" />
        </div>
      </div>
    </div>
  );
}
