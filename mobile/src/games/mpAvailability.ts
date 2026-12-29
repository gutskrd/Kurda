import { useCallback, useEffect, useState } from 'react';
import type { GameDifficulty, LetterDialect, MultiGame } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';

/**
 * Where a multiplayer learning game is offered now (`GET /mp/:game/availability`), per dialect, for a game that says
 * more than yes or no: Who Am I? names the difficulties its identities fill. Read once while the app runs and shared by
 * every screen, as The Last Letter's is (lastletter/availability.ts).
 */
export interface MpDialectOffer {
  dialect: LetterDialect;
  group: boolean;
  solo: boolean;
  /** Who Am I?: the difficulties it can be played at. */
  difficulties?: GameDifficulty[];
}

/** Each game's read; one that failed resolves to null and is dropped, so the next screen asks again. */
const cached = new Map<MultiGame, Promise<MpDialectOffer[] | null>>();

/** A guest's answer: playing online is for accounts, so the server is not asked and it is offered nowhere. */
const NOWHERE: MpDialectOffer[] = [];

/** Forget what was read, so the next screen asks again (tests, and Settings → Free up space). */
export function forgetMpAvailability(): void {
  cached.clear();
}

/** Where a game is offered: null until answered, and offered nowhere after a failed read, which `failed` tells apart. */
export function useMpAvailability(game: MultiGame, enabled = true): MpDialectOffer[] | null {
  return useMpAvailabilityRead(game, enabled).offers;
}

export function useMpAvailabilityRead(game: MultiGame, enabled = true): { offers: MpDialectOffer[] | null; failed: boolean; reload: () => void } {
  const { client, isGuest } = useAuth();
  const [answer, setAnswer] = useState<MpDialectOffer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0);
  const on = enabled && !isGuest;
  useEffect(() => {
    if (!on) return;
    let alive = true;
    let read = cached.get(game);
    if (!read) {
      read = client.get<{ dialects: MpDialectOffer[] }>(`/mp/${game}/availability`).then((r) => {
        if (r.ok && Array.isArray(r.data?.dialects)) return r.data.dialects;
        // A failed read is not an answer: asked again next time.
        cached.delete(game);
        return null;
      });
      cached.set(game, read);
    }
    void read.then((d) => {
      if (!alive) return;
      setAnswer(d ?? []);
      setFailed(d === null);
    });
    return () => {
      alive = false;
    };
  }, [client, on, game, asked]);
  const reload = useCallback(() => setAsked((n) => n + 1), []);
  return isGuest ? { offers: NOWHERE, failed: false, reload } : { offers: answer, failed, reload };
}

/** The dialects a game is offered in with friends. */
export function groupDialects(answer: readonly MpDialectOffer[] | null): LetterDialect[] {
  return (answer ?? []).filter((a) => a.group).map((a) => a.dialect);
}
