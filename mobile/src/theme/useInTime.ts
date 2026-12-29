import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/** How long a page waits for a card that may stand over what is already there to show. */
export const CARD_WAITS_MS = 1200;

/**
 * Keeps a card from pushing down what somebody already reads under it. What is `ready` waits a moment while the card's
 * answer is still `asking`; a card that comes `late`, or is only asked for once the rest is drawn, is for the next visit.
 */
export function useInTime(ready: boolean, asking: boolean): { waiting: boolean; late: boolean } {
  const [stage, setStage] = useState<'before' | 'drawn' | 'late'>('before');
  useFocusEffect(useCallback(() => () => setStage('before'), []));
  useEffect(() => {
    if (!ready || stage === 'late') return undefined;
    if (stage === 'drawn') {
      if (asking) setStage('late');
      return undefined;
    }
    if (!asking) {
      setStage('drawn');
      return undefined;
    }
    const up = setTimeout(() => setStage('late'), CARD_WAITS_MS);
    return () => clearTimeout(up);
  }, [ready, asking, stage]);
  return { waiting: ready && asking && stage === 'before', late: stage === 'late' };
}
