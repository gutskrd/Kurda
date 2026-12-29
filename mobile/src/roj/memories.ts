import { useCallback, useState } from 'react';
import type { RojMemory } from '@kurda/shared';
import type { ApiError, ApiResult } from '../api/types';
import type { ApiClient } from '../api/client';
import { useFocusRead } from '../api/focusRead';
import { useAuth } from '../auth/AuthContext';

/** Memories (Bîranîn): the days someone keeps on their profile, under names, as the server holds them. */

/** `holding` a day of one's own, each memory says whether that day is in it already. */
export const readMemories = (client: ApiClient, userId: string, holding?: string): Promise<ApiResult<{ memories: RojMemory[] }>> =>
  client.get(`/users/${encodeURIComponent(userId)}/memories${holding ? `?holding=${encodeURIComponent(holding)}` : ''}`);

export const newMemory = (client: ApiClient, title: string, items: readonly string[]): Promise<ApiResult<RojMemory>> => client.post('/roj/memories', { title, items });

export const changeMemory = (client: ApiClient, id: string, change: { title?: string; items?: readonly string[] }): Promise<ApiResult<RojMemory>> =>
  client.patch(`/roj/memories/${id}`, change);

export const removeMemory = (client: ApiClient, id: string): Promise<ApiResult<unknown>> => client.delete(`/roj/memories/${id}`);

/**
 * Someone's memories, read again each time the screen comes back; null until the first answer. `show` puts a change of the
 * reader's own on screen before the next read.
 */
export function useMemories(userId: string | null): { memories: RojMemory[] | null; error: ApiError | null; again: () => void; show: (memories: RojMemory[]) => void } {
  const { client } = useAuth();
  const [state, setState] = useState<{ of: string; memories: RojMemory[] } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const again = useFocusRead(
    useCallback(
      (live: () => boolean) => {
        if (!userId) return;
        void readMemories(client, userId).then((res) => {
          if (!live()) return;
          setError(res.ok ? null : res.error);
          if (res.ok) setState({ of: userId, memories: res.data.memories });
        });
      },
      [client, userId],
    ),
  );
  return { memories: state && state.of === userId ? state.memories : null, error, again, show: (memories) => userId && setState({ of: userId, memories }) };
}
