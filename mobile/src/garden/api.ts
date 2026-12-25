import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { knownGarden, type GardenAnswer, type GardenThingView } from '@kurda/shared';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';

/** The garden's actions, each a POST under /me/garden that answers with the garden after it. */
export type GardenAction = 'water' | 'fetch' | 'harvest' | 'buy' | 'move' | 'open' | 'raise' | 'tiles' | 'theme' | 'theme/buy' | 'gift';

/** An action's answer, or why it was refused: the words to show and the server's code, for refusals said more calmly. */
export type GardenResult = { ok: true; answer: GardenAnswer } | { ok: false; error: string; code: string | null; offline: boolean };

export interface GardenHook {
  answer: GardenAnswer | null;
  /** when the answer shown arrived, in milliseconds, which the well's wait (`readyIn`) is counted from */
  at: number;
  error: ApiError | null;
  /** The server has no gardens yet (it answers 404), so the garden is not offered. */
  missing: boolean;
  load: () => Promise<void>;
  /** Runs an action; on success the garden shown becomes the one it answers with. */
  act: (action: GardenAction, body?: Record<string, unknown>) => Promise<GardenResult>;
  /** Shows a gem balance spent outside the garden, as a potion bought from its shop. */
  setGems: (gewher: number) => void;
  /** Shows things where they are going before the server has answered, or back where they were when it refuses. */
  arrange: (things: GardenThingView[]) => void;
}

const known = (answer: GardenAnswer): GardenAnswer => ({ ...answer, garden: knownGarden(answer.garden) });

/**
 * The learner's garden, as on the website (web/src/garden/useGarden.ts), read again whenever its screen comes into
 * view, since a lesson finished elsewhere wakes the garden and the well fills while it is away; opening it also sets
 * down any keepsake the learner has come to.
 */
export function useGarden(): GardenHook {
  const { client } = useAuth();
  const { t } = useI18n();
  const [answer, setAnswer] = useState<GardenAnswer | null>(null);
  const [at, setAt] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);
  const [missing, setMissing] = useState(false);
  // Every read and action takes a turn: a read is shown only while no action began after it, and an action's answer only
  // while no newer one is on screen, so an answer that was slow to arrive never puts the garden back.
  const turn = useRef(0);
  const newest = useRef(0);
  // Only a garden never shown can be missing: a 404 on a later read, as from a server mid-deploy, keeps the one on screen.
  const shown = useRef(false);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    const res = await client.get<GardenAnswer>('/me/garden');
    if (mine !== turn.current) return;
    if (res.ok) {
      newest.current = mine;
      shown.current = true;
      setAnswer(known(res.data));
      setAt(Date.now());
      setError(null);
    } else if (res.error.status === 404 && !shown.current) setMissing(true);
    else setError(res.error);
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const act = useCallback(
    async (action: GardenAction, body: Record<string, unknown> = {}): Promise<GardenResult> => {
      const mine = ++turn.current;
      const res = await client.post<GardenAnswer>(`/me/garden/${action}`, action === 'open' ? undefined : body);
      if (!res.ok) return { ok: false, error: describeError(res.error, t), code: res.error.code ?? null, offline: res.error.kind === 'network' };
      const next = known(res.data);
      if (mine > newest.current) {
        newest.current = mine;
        setAnswer(next);
        setAt(Date.now());
      }
      return { ok: true, answer: next };
    },
    [client, t],
  );

  const setGems = useCallback((gewher: number) => setAnswer((a) => (a ? { ...a, garden: { ...a.garden, gewher } } : a)), []);
  const arrange = useCallback((things: GardenThingView[]) => setAnswer((a) => (a ? { ...a, garden: { ...a.garden, things } } : a)), []);
  return { answer, at, error, missing, load, act, setGems, arrange };
}
