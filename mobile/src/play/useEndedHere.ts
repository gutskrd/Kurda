import { useState } from 'react';

/**
 * Whether the game `id` came to its end while it was on this screen: true from then on, and false for a result opened
 * afterwards, which is read rather than heard and felt again.
 */
export function useEndedHere(id: string, active: boolean, finished: boolean): boolean {
  const [played, setPlayed] = useState<string | null>(null);
  if (active && played !== id) setPlayed(id);
  return finished && played === id;
}
