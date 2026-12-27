/**
 * What the games are played with, as their covers draw it (shared/src/art/game-covers.ts): letter tiles, cards and
 * paper in cream, gold, green, steel, night and red, each a flat face on a deeper edge. They are the same in both
 * themes, since a cream tile is a cream tile by night too, and every face carries an ink that reads on it.
 */
export const PIECE = {
  cream: { face: '#fbf3e4', lip: '#cdb898', ink: '#263540' },
  gold: { face: '#f2b632', lip: '#b37f1a', ink: '#263540' },
  green: { face: '#2b8246', lip: '#1c5a30', ink: '#ffffff' },
  steel: { face: '#667383', lip: '#47515d', ink: '#ffffff' },
  night: { face: '#2b4250', lip: '#172731', ink: '#ffffff' },
  red: { face: '#c23b2e', lip: '#8a241b', ink: '#ffffff' },
} as const;

export type PieceTone = keyof typeof PIECE;

/** Paper's quieter ink, for what stands under a word, and the hollow a tile goes into. */
export const PAPER_SOFT = '#4f5b65';
export const HOLLOW = '#eadcc3';

/** The covers' wood, for a shelf the pieces stand on. */
export const WOOD = { face: '#dba869', lip: '#a2733c' } as const;

/** How far a piece's edge shows under its face. */
export const PIECE_LIP = 4;
