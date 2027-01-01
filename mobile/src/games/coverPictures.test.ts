import { describe, expect, it } from 'vitest';
import { EXERCISE_COVERS, GAME_EMBLEMS, gameEmblemSvg } from '@kurda/shared';
import drawn from '../../assets/covers/drawn.json';
import { COVER_PICTURES } from './coverPictures';

// The mobile tests know no Node types, so the module is named by a variable.
const CRYPTO = 'node:crypto';

describe('the covers’ pictures', () => {
  it('are made from the drawings as they are now: npx tsx mobile/scripts/generate-covers.ts', async () => {
    const { createHash } = (await import(/* @vite-ignore */ CRYPTO)) as { createHash: (kind: string) => { update: (text: string) => { digest: (as: string) => string } } };
    const covers = [...GAME_EMBLEMS, ...EXERCISE_COVERS];
    const now = covers.map((game) => [
      game,
      createHash('sha256')
        .update(gameEmblemSvg({ game, size: 540, idPrefix: 'cover' }))
        .digest('hex')
        .slice(0, 12),
    ]);
    expect(drawn).toEqual(Object.fromEntries(now));
    expect(Object.keys(COVER_PICTURES).sort()).toEqual([...covers].sort());
  });
});
