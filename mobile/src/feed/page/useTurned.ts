import { useCallback, useState } from 'react';

const NONE: ReadonlySet<string> = new Set();

/** The posts of which somebody looked at the other side, by key, so what stands over a page takes the ink of what it shows. */
export function useTurned(): { turned: ReadonlySet<string>; onTurned: (key: string, now: boolean) => void } {
  const [turned, setTurned] = useState(NONE);
  const onTurned = useCallback((key: string, now: boolean) => {
    setTurned((was) => {
      const next = new Set(was);
      if (now) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  return { turned, onTurned };
}
