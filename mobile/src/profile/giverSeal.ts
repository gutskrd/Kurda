import { useEffect, useState } from 'react';
import { giverSealLevel, isGiverSealLevel, type CollectionResponse, type GiverSealLevel } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';

/**
 * The giver's seal a profile wears beside its badges: earned by how many different people they have given to, as the
 * standing of their collection says (`GET /users/:id/collection`). Null before anyone has been given anything, while it
 * is read, for a profile that keeps its collection from the viewer, and when it cannot be read.
 */
export function useGiverSeal(userId: string | null | undefined): GiverSealLevel | null {
  const { client } = useAuth();
  const [seal, setSeal] = useState<{ userId: string; level: GiverSealLevel } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void client.get<CollectionResponse>(`/users/${encodeURIComponent(userId)}/collection`).then((res) => {
      const level = res.ok ? giverSealLevel(res.data?.standing?.givenTo ?? 0) : 0;
      if (live) setSeal(isGiverSealLevel(level) ? { userId, level } : null);
    });
    return () => {
      live = false;
    };
  }, [client, userId]);
  // one profile's seal never shows on the next one opened
  return seal && seal.userId === userId ? seal.level : null;
}
