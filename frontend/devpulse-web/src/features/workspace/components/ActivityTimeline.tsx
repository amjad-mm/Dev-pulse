import { ProjectAvatar } from '@/features/projects/components/ProjectAvatar';
import { UserProfileLink } from '@/shared/components/UserProfileLink';
import { formatRelativeTime } from '@/features/projects/utils/format';
import type { ProjectActivity } from '../types';
import { activityIcon, activityTone } from '../utils/format';

interface ActivityTimelineProps {
  activities: ProjectActivity[];
  compact?: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
}

export function ActivityTimeline({
  activities,
  compact = false,
  hasNextPage = false,
  isFetchingNextPage = false,
  onLoadMore,
}: ActivityTimelineProps) {
  return (
    <div className="flex flex-col gap-2.5">
      {activities.map((activity) => (
        <article
          key={activity.id}
          className="flex items-start gap-2.5 rounded-xl border border-border bg-light-surface px-3 py-2.5"
        >
          <span
            className={`mt-0.5 h-7 w-7 shrink-0 inline-flex items-center justify-center rounded-full ${activityTone(activity.action)}`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {activityIcon(activity.action)}
            </span>
          </span>

          <div className="min-w-0 flex-1">
            <p className="font-body-sm text-primary-text text-pretty">
              {activity.description}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {activity.actor && (
                <span className="inline-flex items-center gap-1">
                  <ProjectAvatar
                    user={activity.actor}
                    className="h-4 w-4 text-[7px]"
                  />
                  <span className="font-label-sm text-secondary-text">
                    <UserProfileLink
                      userId={activity.actor.id}
                      content={
                        <span className="transition-colors hover:text-primary-text">
                          {activity.actor.fullName}
                        </span>
                      }
                      className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-text/40"
                    />
                  </span>
                </span>
              )}
              <span className="font-label-sm text-secondary-text">
                • {formatRelativeTime(activity.createdAt)}
              </span>
            </div>
          </div>
        </article>
      ))}

      {!compact && hasNextPage && onLoadMore && (
        <button
          type="button"
          onClick={onLoadMore}
          disabled={isFetchingNextPage}
          className="mx-auto rounded-full border border-border bg-light-surface px-5 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
        >
          {isFetchingNextPage ? 'Loading more…' : 'Load more activity'}
        </button>
      )}
    </div>
  );
}
