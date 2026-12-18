import { cn } from '@/utils/cn';

export interface PageSkeletonProps {
  className?: string;
  label?: string;
}

/**
 * Full-page route/content skeleton built from shimmering relief blocks.
 * Uses zero rotating spinners and pauses its shimmer under reduced motion.
 */
export function PageSkeleton({
  className,
  label = 'Loading page',
}: PageSkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn('w-full space-y-5', className)}
    >
      <span className="sr-only">{label}...</span>
      <div aria-hidden="true" className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <div className="dp-skeleton h-7 w-40 max-w-[60vw]" />
            <div className="dp-skeleton h-3.5 w-56 max-w-[72vw]" />
          </div>
          <div className="dp-skeleton hidden h-9 w-28 rounded-full sm:block" />
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="dp-skeleton h-28 rounded-[24px]" />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="dp-skeleton h-64 rounded-[24px] xl:col-span-8" />
          <div className="dp-skeleton h-64 rounded-[24px] xl:col-span-4" />
        </div>
      </div>
    </div>
  );
}

export interface CardListSkeletonProps {
  count?: number;
  className?: string;
  itemClassName?: string;
}

/** Stack of shimmering card rows for lists, feeds and widget placeholders. */
export function CardListSkeleton({
  count = 3,
  className,
  itemClassName,
}: CardListSkeletonProps) {
  const items = Math.max(1, Math.floor(count));
  return (
    <div aria-hidden="true" className={cn('space-y-2', className)}>
      {Array.from({ length: items }, (_, index) => (
        <div
          key={index}
          className={cn('dp-skeleton h-16 rounded-xl', itemClassName)}
        />
      ))}
    </div>
  );
}

export interface InlinePulseDotsProps {
  className?: string;
  label?: string;
}

/**
 * Inline three-dot pulse for pending button states. Replaces rotating spinner
 * rings while respecting reduced-motion preferences.
 */
export function InlinePulseDots({ className, label }: InlinePulseDotsProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-[2px]',
        className,
      )}
      role={label ? 'status' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="h-1 w-1 shrink-0 rounded-full bg-current animate-pulse [animation-duration:1s] motion-reduce:animate-none"
          style={{ animationDelay: `${index * 160}ms` }}
        />
      ))}
    </span>
  );
}
