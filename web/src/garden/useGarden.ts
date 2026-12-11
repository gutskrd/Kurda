import { useCallback, useEffect, useRef, useState } from 'react';
import type { GardenAnswer, GardenThingView } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import { useT } from '../i18n/I18nProvider';

/** The garden's actions, each a POST under /me/garden that answers with the garden after it. */
export type GardenAction = 'water' | 'fetch' | 'harvest' | 'buy' | 'move' | 'open' | 'raise' | 'tiles' | 'theme' | 'theme/buy' | 'gift';

/**
 * What an action came to. A refusal carries the server's code, so the page can say it in the garden's own words, and
 * whether the request may not have reached the server, so a retry of the same tap can reuse its request key.
 */
export type GardenResult = { ok: true; answer: GardenAnswer } | { ok: false; error: string; code: string | null; unsure: boolean };

export interface GardenHook {
  answer: GardenAnswer | null;
  /** when the garden shown arrived, in milliseconds, which the well's countdown runs from */
  at: number;
  loading: boolean;
  error: string | null;
  reload: () => void;
  /** Reads the garden again without showing it loading, after a refusal or on coming back to the tab; null if it failed. */
  refresh: () => Promise<GardenAnswer | null>;
  /** Runs an action; on success the garden shown becomes the one it answers with. */
  act: (action: GardenAction, body?: Record<string, unknown>) => Promise<GardenResult>;
  /** Shows a gem balance spent outside the garden, as a potion bought from its shop. */
  setGems: (gewher: number) => void;
  /** Shows things where they are going before the server has answered, or back where they were when it refuses. */
  arrange: (things: GardenThingView[]) => void;
}

/** How long the tab must have been away before coming back reads the garden again: a lesson takes longer than this. */
const AWAY_MS = 20_000;

/**
 * The learner's garden, fetched when the page opens; opening it also sets down any keepsake the learner has come to.
 * Coming back to the tab after a while reads it again, so a lesson finished elsewhere shows the garden it woke.
 */
export function useGarden(): GardenHook {
  const { client, status } = useAuth();
  const t = useT();
  const [answer, setAnswer] = useState<GardenAnswer | null>(null);
  const [at, setAt] = useState(0);
  const arrived = useCallback((a: GardenAnswer) => {
    setAnswer(a);
    setAt(Date.now());
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const signedIn = status === 'signedIn';
  // Each read and action takes a turn, so an answer that arrives after a newer one never replaces it.
  const turn = useRef(0);

  useEffect(() => {
    if (!signedIn) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    const mine = ++turn.current;
    setLoading(true);
    setError(null);
    void client.get<GardenAnswer>('/me/garden').then((res) => {
      if (cancelled || mine !== turn.current) return;
      setLoading(false);
      if (res.ok) arrived(res.data);
      else setError(describeError(res.error, t));
    });
    return () => {
      cancelled = true;
    };
  }, [client, t, signedIn, nonce, arrived]);

  const refresh = useCallback(async (): Promise<GardenAnswer | null> => {
    const mine = ++turn.current;
    const res = await client.get<GardenAnswer>('/me/garden');
    if (!res.ok || mine !== turn.current) return null;
    arrived(res.data);
    return res.data;
  }, [client, arrived]);

  useEffect(() => {
    if (!signedIn) return;
    let hiddenAt: number | null = null;
    const seen = (): void => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now();
      else if (hiddenAt !== null && Date.now() - hiddenAt >= AWAY_MS) {
        hiddenAt = null;
        void refresh();
      }
    };
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [signedIn, refresh]);

  const act = useCallback(
    async (action: GardenAction, body: Record<string, unknown> = {}): Promise<GardenResult> => {
      const mine = ++turn.current;
      const res = await client.post<GardenAnswer>(`/me/garden/${action}`, action === 'open' ? undefined : body);
      if (!res.ok) {
        const unsure = res.error.kind === 'network' || res.error.kind === 'server';
        return { ok: false, error: describeError(res.error, t), code: res.error.code ?? null, unsure };
      }
      if (mine === turn.current) arrived(res.data);
      return { ok: true, answer: res.data };
    },
    [client, t, arrived],
  );

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setGems = useCallback((gewher: number) => setAnswer((a) => (a ? { ...a, garden: { ...a.garden, gewher } } : a)), []);
  const arrange = useCallback((things: GardenThingView[]) => setAnswer((a) => (a ? { ...a, garden: { ...a.garden, things } } : a)), []);
  return { answer, at, loading, error, reload, refresh, act, setGems, arrange };
}
