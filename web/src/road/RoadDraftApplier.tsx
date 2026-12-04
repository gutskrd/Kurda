import { useEffect, useRef } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { forgetRoadDraft, peekRoadDraft } from './draft';

/**
 * Seals the road a visitor built on /start to their account once they have one, whether they made it then or signed
 * in to an older one. An account that already has a road keeps it, and the kept draft is dropped. Renders nothing.
 */
export function RoadDraftApplier(): null {
  const { status, user, client, refreshUser } = useAuth();
  const busy = useRef(false);
  const asked = useRef<string | null>(null);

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
