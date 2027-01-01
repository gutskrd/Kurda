import { startTransition, useEffect, useState } from 'react';

/** How long a page has stood when what nobody can see yet is built, in ms: past its coming in and a first glance. */
export const STOOD_MS = 600;

/**
 * Whether what uses it has stood for a moment. Parts out of sight wait for that, and are then built in the pauses of
 * whatever else the phone does, so the page itself comes in sooner.
 */
export function useStood(): boolean {
  const [stood, setStood] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => startTransition(() => setStood(true)), STOOD_MS);
    return () => clearTimeout(timer);
  }, []);
  return stood;
}
