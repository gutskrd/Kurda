/**
 * The colours of the games' table: the paper a card is printed on, the night of the impostor's own card and of a card's
 * back. They are the same in both themes, since a card is a card by night too; the writing beside them is the page's own
 * (games/GameGround).
 */
import { ACCENT } from '@kurda/shared';
import { PAPER_SOFT, PIECE } from '../games/pieceTones';

export const TABLE = {
  /** The one thing to press, the edge it stands on, and what is written on it. */
  go: ACCENT.light.fill,
  goEdge: ACCENT.light.lip,
  goInk: ACCENT.light.ink,
  /** A card's back and the impostor's own card, and the writing on it. */
  night: PIECE.night.face,
  nightInk: PIECE.night.ink,
  nightSoft: 'rgba(238, 245, 247, 0.78)',
  /** The impostor's own word on their card. */
  impostor: '#ff9c90',
  /** A card's face, and the ink on it. */
  paper: PIECE.cream.face,
  paperInk: PIECE.cream.ink,
  paperSoft: PAPER_SOFT,
  /** The impostor's own word on paper. */
  paperOdd: '#b3261e',
} as const;
