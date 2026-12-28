/**
 * Which games have a cover and the hue each one's stamp is printed in, apart from the covers' drawings (games.ts), so a
 * page that only colours an invite does not carry them.
 */
import type { HueName } from '../hues.js';
import type { PlayGame } from '../play.js';

/** The games that have a cover, by their Games page names. */
export const GAME_EMBLEMS = ['peyvok', 'rhyme', 'race', 'memory-thief', 'detective', 'last-letter', 'impostor', 'who-am-i', 'quiz', 'cloud-flight', 'colouring'] as const;
export type GameEmblem = (typeof GAME_EMBLEMS)[number];

/** What opens and ends on a cover as the games do without being one: the lesson practice's exercises, the round of proverbs and the riddles. Nobody is invited to them, so they have no stamp. */
export const EXERCISE_COVERS = ['build-sentence', 'hear-it', 'proverbs', 'riddles', 'practice-mistakes', 'practice-words', 'practice-listen', 'practice-speak', 'practice-chapter'] as const;
/** Whatever has a cover: a game or an exercise. */
export type CoverName = GameEmblem | (typeof EXERCISE_COVERS)[number];

export function hasCover(v: unknown): v is CoverName {
  return isGameEmblem(v) || (EXERCISE_COVERS as readonly unknown[]).includes(v);
}

/**
 * Each game's stamp hue (shared `hues.ts`): the one nearest its page tint, so a game has one colour on its stamp and its
 * page. The cover must also stand out on the deep night paper, which rules out some pairs (the thief's night sky is lost
 * on indigo). There are nine hues for eleven games: Kevok and Rengok, played only alone and so never on an invite,
 * share the detective's blue and Who Am I?'s teal; every game played with friends keeps a hue of its own for its invites.
 */
export const HUE_OF: Readonly<Record<GameEmblem, HueName>> = {
  peyvok: 'green',
  rhyme: 'pink',
  race: 'orange',
  'memory-thief': 'gold',
  detective: 'blue',
  'last-letter': 'indigo',
  impostor: 'violet',
  'who-am-i': 'teal',
  quiz: 'red',
  'cloud-flight': 'blue',
  colouring: 'teal',
};

export function isGameEmblem(v: unknown): v is GameEmblem {
  return (GAME_EMBLEMS as readonly unknown[]).includes(v);
}

/** The stamp each multiplayer game uses, so its invites and join pages wear the same picture and colour. Story games have none. */
export const PLAY_GAME_EMBLEM: Readonly<Partial<Record<PlayGame, GameEmblem>>> = {
  'wordle-battle': 'peyvok',
  'rhyme-match': 'rhyme',
  'last-letter': 'last-letter',
  impostor: 'impostor',
  'who-am-i': 'who-am-i',
  quiz: 'quiz',
};

/** A game's stamp hue; null for a story game, which has none and uses the page's violet. */
export function playGameHue(game: PlayGame): HueName | null {
  const emblem = PLAY_GAME_EMBLEM[game];
  return emblem ? HUE_OF[emblem] : null;
}
