/**
 * The colouring game: each part of a drawing asks for a colour by its Kurdish name, the player pours in what they think it
 * is, and only when the whole picture is painted does the game say what was right.
 *
 * Easy is one thing in a few large parts and asks in the course's first six colours; middling has more to it and all eleven
 * colours, both written and said; hard is a small scene, and its colours are only said.
 */
import type { GameDifficulty } from '../solo.js';
import { COLOURING_PICTURES, PAINT_IDS, type ColouringPicture, type PaintId } from '../../art/colouring/pictures.js';
import { seeded } from '../../art/svg.js';

/** The first colours the course teaches. */
export const FIRST_PAINTS: readonly PaintId[] = ['red', 'blue', 'green', 'yellow', 'black', 'white'];

/** The pictures of a level: one thing, a thing with its friends, a small scene. */
export const picturesAt = (difficulty: GameDifficulty): readonly ColouringPicture[] => COLOURING_PICTURES.filter((p) => p.level === difficulty);

export const paintsAt = (difficulty: GameDifficulty): readonly PaintId[] => (difficulty === 'beginner' ? FIRST_PAINTS : PAINT_IDS);

/** The name is only heard: written once the player asks for it, or no voice can be played. */
export const onlyHeard = (difficulty: GameDifficulty): boolean => difficulty === 'advanced';

export interface ColouringRound {
  /** The colour each part asks for, in the order the parts are taken up. */
  asks: ReadonlyArray<{ part: string; paint: PaintId }>;
  /** Parts that are painted from the start. */
  painted: Readonly<Partial<Record<string, PaintId>>>;
  /** The paints to choose from. */
  pots: readonly PaintId[];
}

/** How many pots there are to choose from. */
const POTS = { beginner: 6, intermediate: 8, advanced: PAINT_IDS.length } as const;

export function dealColouring(picture: ColouringPicture, difficulty: GameDifficulty, seed: string): ColouringRound {
  const rnd = seeded(`colouring:${picture.id}:${seed}`);
  const look = picture.looks[Math.floor(rnd() * picture.looks.length)]!;
  const asks = picture.parts.map(({ id }, i) => ({ part: id, paint: look[i]! }));
  const asked = new Set(asks.map((a) => a.paint));
  const others = paintsAt(difficulty).filter((p) => !asked.has(p)).sort(() => rnd() - 0.5);
  const pots = new Set([...asked, ...others.slice(0, Math.max(0, POTS[difficulty] - asked.size))]);
  return { asks, painted: picture.given ?? {}, pots: PAINT_IDS.filter((p) => pots.has(p)) };
}
