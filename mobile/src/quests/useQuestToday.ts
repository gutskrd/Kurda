import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { Quest, QuestDay } from '@kurda/shared';
import { lastTime, useForNextTime } from '../api/opening';
import { useAuth } from '../auth/AuthContext';

/** Today's quests as Home's day reads them, again whenever Home comes into view. */
export interface QuestToday {
  day: QuestDay | null;
  status: 'loading' | 'ready' | 'failed';
  reload: () => void;
  /** Chests ready to open, today's and earlier days'. */
  chests: Quest[];
  /** Today's quests done. */
  done: number;
}

const QUESTS = 'quests';

/**
 * Read from `GET /me/quests` while `enabled` (a signed-in account, not a guest) each time the screen comes into view, and
 * as the app opens started from what earlier today showed.
 */
export function useQuestToday(enabled = true): QuestToday {
  const { client, user } = useAuth();
  const [day, setDay] = useState<QuestDay | null>(() => (enabled ? lastTime<QuestDay>(QUESTS) : null));
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(day ? 'ready' : 'loading');
  useForNextTime(enabled ? user?.id : null, QUESTS, () => day);
  const load = useCallback(() => {
    if (!enabled) return undefined;
    let live = true;
    void client.get<QuestDay>('/me/quests').then((res) => {
      if (!live) return;
      if (res.ok && Array.isArray(res.data?.quests)) setDay(res.data);
      // A failed reload keeps what was shown.
      setStatus((was) => (res.ok ? 'ready' : was === 'ready' ? 'ready' : 'failed'));
    });
    return () => {
      live = false;
    };
  }, [client, enabled]);
  useFocusEffect(load);
  const reload = useCallback(() => {
    setStatus('loading');
    load();
  }, [load]);
  // An earlier day's unopened chest counts as waiting, as today's do.
  const chests = useMemo(() => (day ? [...day.quests, ...(day.waiting ?? [])].filter((q) => q.claimable) : []), [day]);
  const done = day ? day.quests.filter((q) => q.progress >= q.target).length : 0;
  return { day, status, reload, chests, done };
}
