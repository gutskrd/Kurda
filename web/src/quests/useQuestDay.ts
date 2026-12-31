import { useCallback, useEffect, useMemo, useState } from 'react';
import { questRows, waitingRows, withOpened, type QuestDay, type QuestRow } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import { useT } from '../i18n/I18nProvider';

interface QuestDayState {
  day: QuestDay | null;
  error: string | null;
  loading: boolean;
}

/** Today's quests (GET /me/quests), read once when `enabled`, with a reload; an answer without the list counts as failed. */
export function useQuestDay(enabled = true): QuestDayState & { reload: () => void } {
  const { client } = useAuth();
  const t = useT();
  const [state, setState] = useState<QuestDayState>({ day: null, error: null, loading: enabled });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    void client.get<QuestDay>('/me/quests').then((res) => {
      if (!live) return;
      if (res.ok && Array.isArray(res.data?.quests)) setState({ day: res.data, error: null, loading: false });
      else setState({ day: null, error: res.ok ? t('quests.loadFailed') : describeError(res.error, t), loading: false });
    });
    return () => {
      live = false;
    };
  }, [client, enabled, nonce, t]);

  return { ...state, reload };
}

/** Today's quests as Home shows them: the rows, the earlier days' still waiting, and the chests ready to open. */
export interface QuestBoard extends QuestDayState {
  reload: () => void;
  rows: QuestRow[];
  earlier: QuestRow[];
  /** Today's chests first, then those still waiting from earlier days, newest first. */
  chests: QuestRow[];
  /** Today's quests done. */
  done: number;
  /** Marks a chest opened here, before the server is asked again. */
  opened: (id: string) => void;
}

/** Today's quests read once, with the chests opened since kept open (`withOpened`), for Home's card and its sheets. */
export function useQuestBoard(): QuestBoard {
  const day = useQuestDay();
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const rows = useMemo(() => withOpened(questRows(day.day), open), [day.day, open]);
  const earlier = useMemo(() => withOpened(waitingRows(day.day), open), [day.day, open]);
  const chests = useMemo(() => [...rows, ...earlier].filter((r) => r.claimable), [rows, earlier]);
  const opened = useCallback((id: string) => setOpen((s) => new Set(s).add(id)), []);
  return { ...day, rows, earlier, chests, done: rows.filter((r) => r.to >= r.target).length, opened };
}
