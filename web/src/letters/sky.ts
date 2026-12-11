import { useEffect, useState } from 'react';
import { treeSkyAt, type TreeSky } from '@kurda/shared';

/** The sky over the reader by their own clock, rechecked every few minutes so an open page sees evening come. */
export function useSky(): TreeSky {
  const [sky, setSky] = useState<TreeSky>(() => treeSkyAt(new Date().getHours()));
  useEffect(() => {
    const id = window.setInterval(() => setSky(treeSkyAt(new Date().getHours())), 5 * 60_000);
    return () => window.clearInterval(id);
  }, []);
  return sky;
}
