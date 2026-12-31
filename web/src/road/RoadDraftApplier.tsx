import { useEffect, useRef } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { rememberRoadDialect } from '../stories/prefs';
import { forgetRoadDraft, peekRoadDraft } from './draft';

/**
 * Seals the road a visitor built on /start to their account once they have one, whether they made it then or signed
 * in to an older one. An account that already has a road keeps it, and the kept draft is dropped. It also keeps this
 * browser's note of which Kurdish the road is in (stories/prefs.ts) in step with the account. Renders nothing.
 */
export function RoadDraftApplier(): null {
  const { status, user, client, refreshUser } = useAuth();
  const busy = useRef(false);
  const asked = useRef<string | null>(null);

  // A road not yet known says nothing; one sealed before the question was asked has no Kurdish chosen.
  const chosen = user?.road === undefined ? undefined : (user.road?.dialect ?? null);
  useEffect(() => {
    if (status === 'signedIn' && chosen !== undefined) rememberRoadDialect(chosen);
  }, [status, chosen]);

  useEffect(() => {
    if (status !== 'signedIn' || !user || busy.current) return;
    const draft = peekRoadDraft();
    if (!draft) return;
    if (user.road) {
      forgetRoadDraft();
      return;
    }
    // A fresh sign-in answers without the road; /me says whether there is one.
    if (user.road === undefined) {
      if (asked.current === user.id) return;
      asked.current = user.id;
      void refreshUser();
      return;
    }
    busy.current = true;
    void client.put('/me/road', draft).then(async (res) => {
      // A refusal means the draft cannot be sealed as it is; it is not kept to be refused again.
      if (res.ok || res.error.kind === 'client') forgetRoadDraft();
      if (res.ok) await refreshUser();
      busy.current = false;
    });
  }, [status, user, client, refreshUser]);

  return null;
}
