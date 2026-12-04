import { useEffect, useState } from 'react';
import type { RoadPlan } from '@kurda/shared';
import { heldRoadDraft, onRoadDraft, readRoadDraft } from './draft';

/**
 * The road kept on this phone before the account exists (road/draft.ts): read once as the screen opens, then followed
 * as it is kept or forgotten. `ready` is false until the first read has answered.
 */
export function useRoadDraft(): { draft: RoadPlan | null; ready: boolean } {
  const [draft, setDraft] = useState<RoadPlan | null>(heldRoadDraft);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    const stop = onRoadDraft((plan) => {
      if (live) setDraft(plan);
    });
    void readRoadDraft().then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
      stop();
    };
  }, []);
  return { draft, ready };
}
