import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { GardenAnswer } from '@kurda/shared';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';

/** The garden's actions, each a POST under /me/garden that answers with the garden after it. */
export type GardenAction = 'water' | 'harvest' | 'buy' | 'move' | 'open';

export type GardenResult = { ok: true; answer: GardenAnswer } | { ok: false; error: string };

export interface GardenHook {
  answer: GardenAnswer | null;
  error: ApiError | null;
  /** The server has no gardens yet (it answers 404), so the garden is not offered. */
  missing: boolean;
  load: () => Promise<void>;
  /** Runs an action; on success the garden shown becomes the one it answers with. */
  act: (action: GardenAction, body?: Record<string, unknown>) => Promise<GardenResult>;
  /** Shows a gem balance spent outside the garden, as a potion bought from its shop. */
  setGems: (gewher: number) => void;
}

/**
 * The learner's garden, as on the website (web/src/garden/useGarden.ts), read again whenever its screen comes into
 * view since lessons elsewhere bring water; opening it also sets down any keepsake the learner has come to.
 */
export function useGarden(): GardenHook {
  const { client } = useAuth();
  const { t } = useI18n();
  const [answer, setAnswer] = useState<GardenAnswer | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [missing, setMissing] = useState(false);

  const load = useCallback(async () => {
    const res = await client.get<GardenAnswer>('/me/garden');
    if (res.ok) {
      setAnswer(res.data);
      setError(null);
    } else if (res.error.status === 404) setMissing(true);
    else setError(res.error);
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const act = useCallback(
    async (action: GardenAction, body: Record<string, unknown> = {}): Promise<GardenResult> => {
      const res = await client.post<GardenAnswer>(`/me/garden/${action}`, action === 'open' ? undefined : body);
      if (!res.ok) return { ok: false, error: describeError(res.error, t) };
      setAnswer(res.data);
      return { ok: true, answer: res.data };
    },
    [client, t],
  );

  const setGems = useCallback((gewher: number) => setAnswer((a) => (a ? { ...a, garden: { ...a.garden, gewher } } : a)), []);
  return { answer, error, missing, load, act, setGems };
}
