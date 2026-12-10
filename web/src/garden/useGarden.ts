import { useCallback, useEffect, useState } from 'react';
import type { GardenAnswer } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import { useT } from '../i18n/I18nProvider';

/** The garden's actions, each a POST under /me/garden that answers with the garden after it. */
export type GardenAction = 'water' | 'harvest' | 'buy' | 'move' | 'open';

export type GardenResult = { ok: true; answer: GardenAnswer } | { ok: false; error: string };

export interface GardenHook {
  answer: GardenAnswer | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  /** Runs an action; on success the garden shown becomes the one it answers with. */
  act: (action: GardenAction, body?: Record<string, unknown>) => Promise<GardenResult>;
  /** Shows a gem balance spent outside the garden, as a potion bought from its shop. */
  setGems: (gewher: number) => void;
}

/** The learner's garden, fetched when the page opens; opening it also sets down any keepsake the learner has come to. */
export function useGarden(): GardenHook {
  const { client, status } = useAuth();
  const t = useT();
  const [answer, setAnswer] = useState<GardenAnswer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const signedIn = status === 'signedIn';

  useEffect(() => {
    if (!signedIn) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void client.get<GardenAnswer>('/me/garden').then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (res.ok) setAnswer(res.data);
      else setError(describeError(res.error, t));
    });
    return () => {
      cancelled = true;
    };
  }, [client, t, signedIn, nonce]);

  const act = useCallback(
    async (action: GardenAction, body: Record<string, unknown> = {}): Promise<GardenResult> => {
      const res = await client.post<GardenAnswer>(`/me/garden/${action}`, action === 'open' ? undefined : body);
      if (!res.ok) return { ok: false, error: describeError(res.error, t) };
      setAnswer(res.data);
      return { ok: true, answer: res.data };
    },
    [client, t],
  );

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setGems = useCallback((gewher: number) => setAnswer((a) => (a ? { ...a, garden: { ...a.garden, gewher } } : a)), []);
  return { answer, loading, error, reload, act, setGems };
}
