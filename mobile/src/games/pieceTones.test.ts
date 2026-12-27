import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@kurda/shared';
import { HOLLOW, PAPER_SOFT, PIECE } from './pieceTones';

describe('the games’ pieces', () => {
  it('carry an ink that reads on their face, and stand on a darker edge', () => {
    for (const [tone, { face, lip, ink }] of Object.entries(PIECE)) {
      expect(contrastRatio(ink, face), tone).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio('#ffffff', lip), tone).toBeGreaterThan(contrastRatio('#ffffff', face));
    }
  });

  it('keep the quieter ink readable on paper, and in a hollow', () => {
    expect(contrastRatio(PAPER_SOFT, PIECE.cream.face)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(PAPER_SOFT, HOLLOW)).toBeGreaterThanOrEqual(4.4);
  });
});
