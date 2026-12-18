import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';
import { inventory, type InventoryItem } from '../profile/cosmetics';

/**
 * What you own, for the Shop's Yours side: read the first time that side shows, and again with each `round` (a pull or
 * a purchase) once it has shown, so browsing the Shop alone never asks for it.
 */
export function useOwned(
  round: number,
  wanted: boolean,
): { items: readonly InventoryItem[] | null; error: ApiError | null; retry: () => void } {
  const { client } = useAuth();
  const [read, setRead] = useState<{ round: number; items: InventoryItem[] } | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [tries, setTries] = useState(0);
  const had = read?.round ?? null;

  useEffect(() => {
    if (!wanted || had === round) return;
    let live = true;
    void inventory(client).then((res) => {
      if (!live) return;
      setError(res.ok ? null : res.error);
      if (res.ok) setRead({ round, items: res.data.items });
    });
    return () => {
      live = false;
    };
  }, [client, wanted, round, had, tries]);

  const retry = useCallback(() => setTries((n) => n + 1), []);
  return { items: read?.items ?? null, error, retry };
}
