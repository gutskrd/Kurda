/** An evening of Impostor on one phone, apart from its screens: what it holds, what the phone keeps, and taps taken back. */
import { couchKept, type CouchCard, type CouchKept, type CouchSettings, type CouchState, type GameDialect, type GameDifficulty } from '@kurda/shared';

const KEPT = 'hevalo.couch';

/** How long a tap can be taken back: long enough to see the slip, short enough not to hold the room up. */
export const UNDO_MS = 3000;

/** What this phone remembers from the last evening: the names and how the game was set. Anything else it finds, it ignores. */
export function readKept(): CouchKept | null {
  try {
    return couchKept(JSON.parse(localStorage.getItem(KEPT) ?? 'null'));
  } catch {
    return null;
  }
}

/** Remembers the names and how the game was set for the next evening on this phone. */
export function keep(kept: CouchKept): void {
  try {
    localStorage.setItem(KEPT, JSON.stringify(kept));
  } catch {
    // a phone that will not keep them only asks for the names again next time
  }
}

/** A seed for one round's draws, from the browser's own random numbers. */
export function freshSeed(): string {
  const words = new Uint32Array(4);
  crypto.getRandomValues(words);
  return [...words].map((w) => w.toString(16).padStart(8, '0')).join('');
}

export interface Evening {
  dialect: GameDialect;
  difficulty: GameDifficulty;
  category: string | null;
  /** The room's settings, which every round is dealt from, so a plain fallback round does not carry over. */
  wanted: CouchSettings;
  deck: CouchCard[];
  /** the card being played, by its place in the deck */
  at: number;
  /** how many rounds have been started this evening */
  played: number;
  game: CouchState;
  /** the points before this round, by seat */
  totals: number[];
}

/** Cards dealt and not played yet: the evening goes on with them when the room changes its players or its rules. */
export interface CardsLeft {
  dialect: GameDialect;
  difficulty: GameDifficulty;
  category: string | null;
  cards: CouchCard[];
}

/** What an evening leaves unplayed; null once its last card is out. */
export function cardsLeft(evening: Evening): CardsLeft | null {
  const cards = evening.deck.slice(evening.at + 1);
  return cards.length > 0 ? { dialect: evening.dialect, difficulty: evening.difficulty, category: evening.category, cards } : null;
}

/** Whether the cards left are of the kind the room chose. */
export function leftFits(left: CardsLeft | null, dialect: GameDialect, difficulty: GameDifficulty, category: string | null): left is CardsLeft {
  return left !== null && left.dialect === dialect && left.difficulty === difficulty && left.category === category;
}

/** A tap the room may take back for a moment: the round before it and after it. */
export interface Take {
  before: CouchState;
  after: CouchState;
  /** the tap shows something new, so it waits out the moment before it is played (see Couch.tsx) */
  held: boolean;
  /** what was chosen, said while a held tap waits */
  said: string;
  /** when it was made, so a second tap starts its own moment */
  at: number;
}

/** Whether a step shows the room something an undo could not take back: a vote counted, someone caught, the cards turned over. */
export function showsOutcome(before: CouchState, after: CouchState): boolean {
  return after.phase !== before.phase && after.phase !== 'vote';
}
