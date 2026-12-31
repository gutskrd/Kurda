import { useCallback } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useOptimisticSend } from '../lib/optimistic';
import { useRail } from './RailProvider';
import { railEdits } from './useSocialRail';

/**
 * Unfollowing a friend from the Friends page once it is confirmed, which ends the friendship: they leave the social rail
 * at once and the server is told in the background (lib/optimistic.ts). A refusal brings them back, runs `undo` for
 * whatever the caller took away, and says why.
 */
export function useUnfriend(): (userId: string, undo?: () => void) => Promise<void> {
  const { client } = useAuth();
  const { adjust } = useRail();
  const sendShown = useOptimisticSend();
  return useCallback(
    async (userId, undo) => {
      const change = adjust(railEdits.personGone(userId));
      await sendShown(() => client.delete(`/users/${userId}/follow`), {
        keep: change.keep,
        undo: () => {
          change.undo();
          undo?.();
        },
      });
    },
    [client, adjust, sendShown],
  );
}
