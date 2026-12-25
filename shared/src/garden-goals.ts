/**
 * The garden's goals card: what today asks, the next animal to come, and the season's long goal. Goals only point the
 * way: nothing is paid for meeting one and nothing is lost for missing one, so they never press a learner.
 */
import { type GardenKey, type GardenLevel, type MyGarden } from './garden.js';
import { gardenBeauty, nextVisitor, type GardenVisitorKey } from './garden-beauty.js';

/** Progress toward a goal: how far along, of how much. */
export interface GoalProgress {
  done: number;
  of: number;
}

/** Today's three steps, each done or not. */
export interface GardenToday {
  /** a lesson has woken the garden today, so what grows has gathered */
  learned: boolean;
  /** nothing standing waits to be picked */
  picked: boolean;
  /** no water waits for something that drinks */
  poured: boolean;
}

/** The season's goal: the next ring of land, with the drops it waits for, while there is one; then the cheapest finer look something standing can have. */
export type GardenSeasonGoal =
  | { goal: 'land'; to: GardenLevel; drops: GoalProgress; gewher: GoalProgress }
  | { goal: 'look'; id: string; kind: GardenKey; to: number; gewher: GoalProgress };

export interface GardenGoals {
  today: GardenToday;
  beauty: number;
  /** the next animal to come and the beauty it waits for; null once all have come */
  visitor: { kind: GardenVisitorKey; beauty: GoalProgress } | null;
  season: GardenSeasonGoal | null;
}

const toward = (done: number, of: number): GoalProgress => ({ done: Math.max(0, Math.min(done, of)), of });

export function gardenGoals(g: MyGarden): GardenGoals {
  const standing = g.things.filter((t) => t.u !== null && t.v !== null);
  const today: GardenToday = {
    learned: g.woke === true,
    // A full well is fetched, never picked.
    picked: !standing.some((t) => t.ready && t.kind !== 'well'),
    poured: g.water === 0 || !standing.some((t) => t.toward !== null && !t.ready),
  };
  const beauty = gardenBeauty(g);
  const next = nextVisitor(beauty);
  const visitor = next ? { kind: next.kind, beauty: toward(beauty, next.beauty) } : null;
  let season: GardenSeasonGoal | null = null;
  if (g.next) {
    season = { goal: 'land', to: g.next.to, drops: toward(g.next.poured - g.next.dropsLeft, g.next.poured), gewher: toward(g.gewher, g.next.price) };
  } else {
    for (const t of standing) {
      if (t.stage !== 2 || t.raise === null) continue;
      if (season?.goal === 'look' && season.gewher.of <= t.raise.gewher) continue;
      season = { goal: 'look', id: t.id, kind: t.kind, to: t.raise.to, gewher: toward(g.gewher, t.raise.gewher) };
    }
  }
  return { today, beauty, visitor, season };
}
