import { requireSupabaseClient } from '@/shared/lib/supabase';
import { friendlySupabaseError } from '@/features/auth/lib/auth-errors';
import type { NotificationItem } from '../types';

const NOTIFICATION_SELECT =
  'id, user_id, title, body, type, is_read, link, created_at';

function mapNotification(row: Record<string, unknown>): NotificationItem {
  return {
    id: String(row.id ?? ''),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    type: String(row.type ?? 'system'),
    isRead: Boolean(row.is_read),
    link:
      typeof row.link === 'string' && row.link.trim().length > 0
        ? row.link.trim()
        : null,
    createdAt: String(row.created_at ?? ''),
  };
}

async function requireSignedInUserId(): Promise<string> {
  const client = requireSupabaseClient();
  const { data, error } = await client.auth.getUser();
  const userId = data.user?.id;
  if (error || !userId) {
    throw new Error('Please sign in to view your notifications.');
  }
  return userId;
}

export const notificationsApi = {
  getNotifications: async (): Promise<NotificationItem[]> => {
    const client = requireSupabaseClient();
    await requireSignedInUserId();
    const { data, error } = await client
      .from('notifications')
      .select(NOTIFICATION_SELECT)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      throw new Error(
        friendlySupabaseError(error, 'Unable to load your notifications.'),
      );
    }

    return ((data ?? []) as Array<Record<string, unknown>>).map(
      mapNotification,
    );
  },

  getUnreadCount: async (): Promise<number> => {
    const client = requireSupabaseClient();
    const { data: authData } = await client.auth.getUser();
    const userId = authData.user?.id;
    if (!userId) return 0;

    const { count, error } = await client
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) {
      throw new Error(
        friendlySupabaseError(error, 'Unable to load unread count.'),
      );
    }
    return typeof count === 'number' ? count : 0;
  },

  markRead: async (notificationId: string): Promise<void> => {
    const client = requireSupabaseClient();
    const userId = await requireSignedInUserId();
    const { error } = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(
        friendlySupabaseError(error, 'Unable to update this notification.'),
      );
    }
  },

  markAllRead: async (): Promise<void> => {
    const client = requireSupabaseClient();
    const userId = await requireSignedInUserId();
    const { error } = await client
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);

    if (error) {
      throw new Error(
        friendlySupabaseError(error, 'Unable to update your notifications.'),
      );
    }
  },
};
