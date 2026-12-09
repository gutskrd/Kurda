import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { couchKept, type CouchCard, type CouchKept, type CouchSettings, type CouchState, type GameDialect, type GameDifficulty } from '@kurda/shared';
import { newDeviceId } from '../auth/deviceId';

/** The couch game's evening as the phone holds it, what it remembers for next time, and the moment to take a tap back. */

const KEPT = 'hevalo_couch_v1';
/** How long a tap can be taken back: long enough to see the slip, short enough not to hold the room up. */
export const UNDO_MS = 3000;

/** What this phone remembers from the last evening: the names and how the game was set; anything else is ignored. */
export async function readKept(): Promise<CouchKept | null> {
  try {
    const raw = Platform.OS === 'web' ? (globalThis.localStorage?.getItem(KEPT) ?? null) : await SecureStore.getItemAsync(KEPT);
    return raw ? couchKept(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export async function writeKept(kept: CouchKept): Promise<void> {
  try {
    const value = JSON.stringify(kept);
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEPT, value);
    else await SecureStore.setItemAsync(KEPT, value);
  } catch {
    // A phone that will not keep them only asks for the names again next time.
  }
}

/** A seed for one round's draws, from the phone's own random generator (the one a new device id comes from). */
export const freshSeed = (): string => newDeviceId();

export interface Evening {
  dialect: GameDialect;
  difficulty: GameDifficulty;
  category: string | null;
  /**
   * How the room set the game. Every round is dealt from this rather than the round before, so after a card with no
   * second word the next is played the way the room chose.
   */
  wanted: CouchSettings;
  deck: CouchCard[];
  /** The card being played, by its place in the deck. */
  at: number;
  /** How many rounds have been started this evening. */
  played: number;
  game: CouchState;
  /** The points before this round, by seat. */
  totals: number[];
}

/** A tap the room may take back for a moment: the round before it and after it. */
export interface Take {
  before: CouchState;
  after: CouchState;
  /** The tap shows something new, so it waits out the moment before it is played. */
  held: boolean;
  /** What was chosen, said while a held tap waits. */
  said: string;
  /** When it was made, so a second tap starts its own moment. */
  at: number;
}

/** Whether a step shows the room something an undo could not take back: a vote counted, someone caught, the cards turned over. */
export function showsOutcome(before: CouchState, after: CouchState): boolean {
  return after.phase !== before.phase && after.phase !== 'vote';
}
