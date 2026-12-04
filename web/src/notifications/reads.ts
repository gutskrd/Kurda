import { useCallback } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useOptimisticSend } from '../lib/optimistic';
import { useRail } from '../social/RailProvider';
import { railEdits, type RailNotification } from '../social/useSocialRail';

/**
 * Marking notifications read and removing them. Each change shows at once on the rail's copy, so the bell and every
 * count agree, and is taken back with a notice if the server refuses (lib/optimistic.ts); the server keeps them, so
 * the phone agrees.
 */
export function useNotificationReads(): {
  isUnread: (n: RailNotification) => boolean;
  unread: number;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  remove: (id: string) => Promise<void>;
} {
  const { client } = useAuth();
  const { data, adjust } = useRail();
  const sendShown = useOptimisticSend();
  const isUnread = useCallback((n: RailNotification) => n.readAt === null, []);

  const markRead = useCallback(
    async (id: string) => {
      await sendShown(() => client.post(`/me/notifications/${id}/read`), adjust(railEdits.notificationRead(id)), { goneIsDone: true });
    },
    [client, adjust, sendShown],
  );

  const markAllRead = useCallback(async () => {
    await sendShown(() => client.post('/me/notifications/read-all'), adjust(railEdits.allNotificationsRead()));
  }, [client, adjust, sendShown]);

  const remove = useCallback(
    async (id: string) => {
      // One already gone from the server is gone here too.
      await sendShown(() => client.delete(`/me/notifications/${id}`), adjust(railEdits.notificationRemoved(id)), { goneIsDone: true });
    },
    [client, adjust, sendShown],
  );

  return { isUnread, unread: data.notifications.filter(isUnread).length, markRead, markAllRead, remove };
}
