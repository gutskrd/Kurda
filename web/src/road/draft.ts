/**
 * The road a visitor builds on /start before they have an account, kept in this browser until the account exists and
 * `RoadDraftApplier` seals it to them. Kept a day at most, checked whole when read back, and forgotten once used.
 */
import { parseRoadPlan, type RoadPlan } from '@kurda/shared';

const KEY = 'hevalo.roadDraft';
const KEEP_MS = 24 * 60 * 60 * 1000;

export function keepRoadDraft(plan: RoadPlan): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ plan, at: Date.now() }));
  } catch {
    // Nowhere to keep it: the learner builds it again once signed in.
  }
}

/** The kept road, if there is a sound one still in date; it stays kept. */
export function peekRoadDraft(): RoadPlan | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { plan, at } = JSON.parse(raw) as { plan?: unknown; at?: unknown };
    if (typeof at !== 'number' || Date.now() - at > KEEP_MS || Date.now() < at) return null;
    return parseRoadPlan(plan);
  } catch {
    return null;
  }
}

export function forgetRoadDraft(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing kept
  }
}
