import { useCallback, useState } from 'react';
import type { RojMemory } from '@kurda/shared';
import type { ApiResult } from '../api/types';
import type { ApiClient } from '../api/client';
import { useTabFocusLoad } from '../navigation/tabFocusLoad';
import { useKept } from '../api/kept';
import { useAuth } from '../auth/AuthContext';
import { useRojOpen } from './store';

/** Memories (Bîranîn): the days someone keeps on their profile, under names, as the server holds them. */

/** `holding` a day of one's own, each memory says whether that day is in it already. */
export const readMemories = (client: ApiClient, userId: string, holding?: string): Promise<ApiResult<{ memories: RojMemory[] }>> =>
  client.get(`/users/${encodeURIComponent(userId)}/memories${holding ? `?holding=${encodeURIComponent(holding)}` : ''}`);

export const newMemory = (client: ApiClient, title: string, items: readonly string[]): Promise<ApiResult<RojMemory>> => client.post('/roj/memories', { title, items });

export const changeMemory = (client: ApiClient, id: string, change: { title?: string; items?: readonly string[] }): Promise<ApiResult<RojMemory>> =>
  client.patch(`/roj/memories/${id}`, change);

export const removeMemory = (client: ApiClient, id: string): Promise<ApiResult<unknown>> => client.delete(`/roj/memories/${id}`);

export interface Memories {
  /** null until the first answer, and where days are off */
  memories: RojMemory[] | null;
  /** Not answered yet, nor failed. */
  asking: boolean;
  again: () => void;
  /** Puts a change of the reader's own on screen before the next read. */
  show: (memories: RojMemory[]) => void;
}

/** Someone's memories, read again back from any page, and kept so a second visit opens with them. */
export function useMemories(userId: string | null): Memories {
  const { client } = useAuth();
  const open = useRojOpen();
  const of = open ? userId : null;
  const [memories, show] = useKept<RojMemory[] | null>(`memories:${of ?? ''}`, null);
  const [failed, setFailed] = useState<string | null>(null);
  const again = useTabFocusLoad(
    useCallback(
      async (live: () => boolean) => {
        if (!of) return false;
        const res = await readMemories(client, of);
        if (!live()) return false;
        setFailed(res.ok ? null : of);
        if (res.ok) show(res.data.memories);
        return res.ok;
      },
      [client, of, show],
    ),
  );
  return { memories, asking: of !== null && memories === null && failed !== of, again, show };
}
