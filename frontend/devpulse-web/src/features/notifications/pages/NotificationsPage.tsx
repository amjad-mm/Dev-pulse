import { Link } from 'react-router-dom';
import { PageHeader } from '@/shared/components/PageHeader';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '../hooks/useNotifications';
import type { NotificationItem } from '../types';

function formatNotificationTime(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function NotificationRow({
  item,
  onMarkRead,
  marking,
}: {
  item: NotificationItem;
  onMarkRead: (id: string) => void;
  marking: boolean;
}) {
  return (
    <li
      className={`rounded-2xl border p-4 ${
        item.isRead
          ? 'border-border bg-light-surface'
          : 'border-lavender bg-light-surface-subtle'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {!item.isRead && (
              <span
                className="inline-block h-2 w-2 rounded-full bg-lavender"
                aria-label="Unread"
              />
            )}
            <p className="font-title-md text-primary-text">{item.title}</p>
          </div>
          {item.body && (
            <p className="mt-1 font-body-sm text-secondary-text whitespace-pre-wrap">
              {item.body}
            </p>
          )}
          <p className="mt-2 font-label-sm text-secondary-text">
            <span className="capitalize">{item.type.replace(/_/g, ' ')}</span>
            {' · '}
            {formatNotificationTime(item.createdAt)}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          {!item.isRead && (
            <button
              type="button"
              onClick={() => onMarkRead(item.id)}
              disabled={marking}
              className="rounded-full border border-border px-3 py-1 font-label-sm text-primary-text disabled:opacity-60"
            >
              {marking ? 'Marking…' : 'Mark read'}
            </button>
          )}
          {item.link && (
            <Link
              to={item.link}
              className="font-label-sm text-primary-text underline"
            >
              Open
            </Link>
          )}
        </div>
      </div>
    </li>
  );
}

export function NotificationsPage() {
  useDocumentTitle('Notifications');
  const notificationsQuery = useNotifications();
  const markReadMutation = useMarkNotificationRead();
  const markAllMutation = useMarkAllNotificationsRead();

  const items = notificationsQuery.data ?? [];
  const unreadCount = items.filter((item) => !item.isRead).length;

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="In-app alerts for discussions, Arena results, community activity, and approvals."
        actions={
          items.length > 0 && unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => markAllMutation.mutate()}
              disabled={markAllMutation.isPending}
              className="rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text disabled:opacity-60"
            >
              {markAllMutation.isPending ? 'Marking all…' : 'Mark all read'}
            </button>
          ) : undefined
        }
      />

      {notificationsQuery.isPending && (
        <div className="flex flex-col gap-3 animate-pulse" aria-hidden="true">
          <div className="h-20 rounded-2xl bg-light-surface-subtle" />
          <div className="h-20 rounded-2xl bg-light-surface-subtle" />
          <div className="h-20 rounded-2xl bg-light-surface-subtle" />
        </div>
      )}

      {notificationsQuery.isError && (
        <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
          <p className="font-title-md text-primary-text">
            Notifications are unavailable.
          </p>
          <p className="mt-1 font-body-sm text-secondary-text">
            {notificationsQuery.error instanceof Error
              ? notificationsQuery.error.message
              : 'Unable to load your notifications.'}
          </p>
          <button
            type="button"
            onClick={() => notificationsQuery.refetch()}
            className="mt-3 rounded-full border border-border px-4 py-1.5 font-body-sm text-primary-text"
          >
            Retry
          </button>
        </div>
      )}

      {!notificationsQuery.isPending &&
        !notificationsQuery.isError &&
        items.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-light-surface p-8 text-center">
            <span
              className="material-symbols-outlined text-[28px] text-secondary-text"
              aria-hidden="true"
            >
              notifications_off
            </span>
            <p className="mt-1 font-title-md text-primary-text">
              No notifications yet
            </p>
            <p className="mt-1 font-body-sm text-secondary-text">
              Activity on your posts, Arena battles, and account will appear
              here.
            </p>
          </div>
        )}

      {!notificationsQuery.isPending &&
        !notificationsQuery.isError &&
        items.length > 0 && (
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <NotificationRow
                key={item.id}
                item={item}
                marking={
                  markReadMutation.isPending &&
                  markReadMutation.variables === item.id
                }
                onMarkRead={(id) => markReadMutation.mutate(id)}
              />
            ))}
          </ul>
        )}
    </div>
  );
}
