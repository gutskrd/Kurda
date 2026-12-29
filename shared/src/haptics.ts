/**
 * How often a phone may buzz, as device-free rules shared by the app and the website (which buzzes on touch screens), so
 * both pace buzzes alike. A buzz means something only while it is rare: a lesson that ends, extends the streak and earns
 * a badge at once buzzes once, and a quick run of taps never becomes a hum. A typewriter's keys, the one buzz meant to
 * come in a run, keep a pace of their own beneath all the others.
 */

/** The moments that may be felt, by what they mean rather than how they feel. */
export type HapticEvent = 'strike' | 'select' | 'hold' | 'tap' | 'correct' | 'wrong' | 'celebrate' | 'error';

export const HAPTIC_EVENTS: readonly HapticEvent[] = ['strike', 'select', 'hold', 'tap', 'correct', 'wrong', 'celebrate', 'error'];

export interface PacingRules {
  /** two buzzes closer than this are one, unless the second says more (`WEIGHT`), so an instantly refused message still feels refused */
  minGapMs: number;
  /** at most `burstMax` buzzes in any window this long; taps, and the buzzes that say something, are each counted apart */
  burstWindowMs: number;
  burstMax: number;
  /** the faint ticks of choices going by under a finger, counted apart as well, so that the tap at the end of them is felt */
  tickMax: number;
  /** a celebration is felt at most once in this long, however many arrive together */
  celebrateGapMs: number;
  /** a typewriter's key strikes come as fast as someone types, so they keep a pace of their own: at most one in this long */
  strikeGapMs: number;
}

export const PACING: PacingRules = {
  minGapMs: 60,
  burstWindowMs: 2000,
  burstMax: 4,
  tickMax: 8,
  celebrateGapMs: 2000,
  strikeGapMs: 30,
};

/** How much each kind of buzz says, for when two arrive at once and the one that says more is kept. */
const WEIGHT: Readonly<Record<HapticEvent, number>> = {
  strike: -1,
  select: 0,
  hold: 1,
  tap: 1,
  correct: 2,
  wrong: 2,
  celebrate: 3,
  error: 3,
};

/** What is counted together: ticks, taps, and what says something, so a run of one never uses up the allowance of the next. */
type Kind = 'tick' | 'tap' | 'word';
function kindOf(event: HapticEvent): Kind {
  if (WEIGHT[event] > WEIGHT.tap) return 'word';
  return event === 'select' ? 'tick' : 'tap';
}

export interface Pacer {
  /** Whether a buzz for `event` at `now` (ms) may be felt; when it may, it is counted. */
  allow(event: HapticEvent, now: number): boolean;
  /** Forgets everything felt so far. */
  reset(): void;
}

export function createPacer(rules: PacingRules = PACING): Pacer {
  let last = Number.NEGATIVE_INFINITY;
  let lastWeight = 0;
  let lastCelebrate = Number.NEGATIVE_INFINITY;
  let lastStrike = Number.NEGATIVE_INFINITY;
  // The buzzes still inside the burst window, oldest first.
  let recent: { at: number; kind: Kind }[] = [];
  return {
    allow(event, now) {
      if (event === 'strike') {
        // A key strike yields to any buzz just felt and is left out of everything else's pacing, so typing never
        // holds back a buzz that says more, nor uses up the allowance of the taps around it.
        if (now - lastStrike < rules.strikeGapMs || now - last < rules.minGapMs) return false;
        lastStrike = now;
        return true;
      }
      if (now - last < rules.minGapMs && WEIGHT[event] <= lastWeight) return false;
      recent = recent.filter((r) => now - r.at < rules.burstWindowMs);
      const kind = kindOf(event);
      if (recent.filter((r) => r.kind === kind).length >= (kind === 'tick' ? rules.tickMax : rules.burstMax)) return false;
      if (event === 'celebrate' && now - lastCelebrate < rules.celebrateGapMs) return false;
      last = now;
      lastWeight = WEIGHT[event];
      recent.push({ at: now, kind });
      if (event === 'celebrate') lastCelebrate = now;
      return true;
    },
    reset() {
      last = Number.NEGATIVE_INFINITY;
      lastWeight = 0;
      lastCelebrate = Number.NEGATIVE_INFINITY;
      lastStrike = Number.NEGATIVE_INFINITY;
      recent = [];
    },
  };
}
