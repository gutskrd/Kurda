/**
 * Today's three goals: one easy, one middling and one hard, drawn from the day so they stay the same all day; a goal
 * met stays met until tomorrow. Also the bests a finished flight is measured against.
 */
import type { FlightSaved, FlightTextKey } from '@kurda/shared';
import { rng } from './paint';

export type GoalId = 'golden' | 'loop' | 'five' | 'flock' | 'tidy' | 'eight' | 'clean';

const TIERS: ReadonlyArray<readonly GoalId[]> = [
  ['golden', 'loop'],
  ['five', 'flock', 'tidy'],
  ['eight', 'clean'],
];

export const GOAL_TEXT: Readonly<Record<GoalId, FlightTextKey>> = {
  golden: 'goalGolden',
  loop: 'goalLoop',
  five: 'goalFive',
  flock: 'goalFlock',
  tidy: 'goalTidy',
  eight: 'goalEight',
  clean: 'goalClean',
};

/** What a flight has done so far, as the goals read it. */
export interface FlightStats {
  golden: number;
  loops: number;
  misses: number;
  bestCombo: number;
  /** the most friends flying with the pigeon at once */
  maxFlock: number;
}

export const NO_STATS: FlightStats = { golden: 0, loops: 0, misses: 0, bestCombo: 0, maxFlock: 0 };

/** The local day as YYYYMMDD. */
export function dayOf(d: Date): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** The day's three goals. */
export function goalsOf(day: number): GoalId[] {
  const r = rng(day);
  return TIERS.map((tier) => tier[Math.floor(r() * tier.length)] ?? tier[0]!);
}

/** Whether a goal is met; the ones about a whole flight are only met once it has `ended`. */
export function goalMet(id: GoalId, s: FlightStats, ended: boolean): boolean {
  switch (id) {
    case 'golden':
      return s.golden > 0;
    case 'loop':
      return s.loops > 0;
    case 'five':
      return s.bestCombo >= 5;
    case 'flock':
      return s.maxFlock >= 3;
    case 'tidy':
      return ended && s.misses <= 1;
    case 'eight':
      return s.bestCombo >= 8;
    case 'clean':
      return ended && s.misses === 0;
  }
}

/** The goals met so far today, from what was saved: none when it was saved on another day. */
export function doneToday(saved: FlightSaved, day: number): GoalId[] {
  const ids = Object.keys(GOAL_TEXT) as GoalId[];
  return saved.goals.day === day ? saved.goals.done.filter((d): d is GoalId => ids.includes(d as GoalId)) : [];
}

/** The bests after a flight: each the higher of the old one and this flight's. */
export function bestAfter(saved: FlightSaved, flight: { streak: number; stars: number; score: number }): FlightSaved['best'] {
  return {
    streak: Math.max(saved.best.streak, flight.streak),
    stars: Math.max(saved.best.stars, flight.stars),
    score: Math.max(saved.best.score, flight.score),
  };
}
