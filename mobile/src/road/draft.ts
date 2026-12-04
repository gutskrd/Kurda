/**
 * The road built before there is an account, kept on this phone until the account exists and `RoadDraftApplier` seals
 * it to it, as the website keeps it in the browser (web/src/road/draft.ts). Kept a day at most, checked whole when read
 * back, and forgotten once used. The last one kept or read is also held in memory, for what must decide at once.
 */
import { parseRoadPlan, type RoadPlan } from '@kurda/shared';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

const KEY = 'hevalo.roadDraft';
const KEEP_MS = 24 * 60 * 60 * 1000;

let store: DeviceStore = deviceStore;
let held: RoadPlan | null = null;
const listeners = new Set<(plan: RoadPlan | null) => void>();

function hold(plan: RoadPlan | null): void {
  held = plan;
  listeners.forEach((l) => l(plan));
}

export async function keepRoadDraft(plan: RoadPlan): Promise<void> {
  hold(plan);
  await store.set(KEY, JSON.stringify({ plan, at: Date.now() }));
}

/** The kept road, if there is a sound one still in date; it stays kept. */
export async function readRoadDraft(): Promise<RoadPlan | null> {
  const raw = await store.get(KEY);
  let plan: RoadPlan | null = null;
  try {
    const { plan: kept, at } = raw ? (JSON.parse(raw) as { plan?: unknown; at?: unknown }) : {};
    // A clock moved back past the day it was kept reads as out of date rather than as kept for ever.
    if (typeof at === 'number' && Date.now() - at <= KEEP_MS && Date.now() >= at) plan = parseRoadPlan(kept);
  } catch {
    plan = null;
  }
  hold(plan);
  return plan;
}

export async function forgetRoadDraft(): Promise<void> {
  hold(null);
  await store.remove(KEY);
}

/** The draft as last kept or read in this run of the app. */
export function heldRoadDraft(): RoadPlan | null {
  return held;
}

/** Hears every change to the held draft; returns the way to stop. */
export function onRoadDraft(listener: (plan: RoadPlan | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For tests: where drafts are kept, and nothing held. */
export function setDraftStore(next: DeviceStore): void {
  store = next;
  held = null;
}
