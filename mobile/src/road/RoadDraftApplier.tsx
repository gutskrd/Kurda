import { useEffect, useRef, useState } from 'react';
import type { DailyGoalStatus, RoadView } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { rememberRoadDialect } from '../learn/courseDialect';
import { forgetRoadDraft, readRoadDraft } from './draft';
import { noteRoadSealed } from './sealMoment';
import { useNewest } from '../theme/useNewest';

/**
 * Seals the road built before there was an account to the account once there is one, whether it was made then (a guest
 * or a sign-up) or the learner signed in to an older one, as the website does. An account that already has a road
 * keeps it, and the kept draft is dropped. A child's profile never takes one. Renders nothing.
 */
export function RoadDraftApplier(): null {
  const auth = useAuth();
  const { status, user, client } = auth;
  // The session's helpers are made afresh each render; the latest are read when needed rather than re-running for them.
  const helpers = useRef(auth);
  useNewest(helpers, auth);
  const busy = useRef(false);
  const missed = useRef(false);
  const asked = useRef<string | null>(null);
  const [round, setRound] = useState(0);

  // This phone follows the account's choice of Kurdish, for the games, stories and letters that open in it.
  const chosen = status !== 'signedIn' || user?.road === undefined ? undefined : (user.road?.dialect ?? null);
  useEffect(() => {
    if (chosen !== undefined) rememberRoadDialect(chosen);
  }, [chosen]);

  useEffect(() => {
    if (status !== 'signedIn' || !user || user.kind === 'child') return;
    // A change while a turn is out (the /me it asked for) is looked at once that turn is over.
    if (busy.current) {
      missed.current = true;
      return;
    }
    busy.current = true;
    void (async () => {
      const draft = await readRoadDraft();
      if (!draft) return;
      if (user.road) {
        await forgetRoadDraft();
        return;
      }
      // A fresh sign-in answers without the road; /me says whether there is one.
      if (user.road === undefined) {
        if (asked.current !== user.id) {
          asked.current = user.id;
          await helpers.current.refreshUser();
        }
        return;
      }
      const res = await client.put<{ road: RoadView; goal?: DailyGoalStatus }>('/me/road', draft);
      // A refusal means the draft cannot be sealed as it is; it is not kept to be refused again.
      if (res.ok || res.error.kind === 'client') await forgetRoadDraft();
      if (res.ok) {
        helpers.current.keepRoad(res.data.road);
        noteRoadSealed(res.data.goal ?? null);
      }
    })().finally(() => {
      busy.current = false;
      if (missed.current) {
        missed.current = false;
        setRound((n) => n + 1);
      }
    });
  }, [status, user, client, round]);

  return null;
}
