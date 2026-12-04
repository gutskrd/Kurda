import type { Journey } from '../auth/guide/StepFlow';

/**
 * Where the first-run flow leaves off when the screens change under it, so the next one (the emailed code, or the
 * birth month after Apple or Google) carries on its dots rather than starting a new count. Held for one named screen
 * and only briefly: a sign-in that never came back must not lend its place to a screen opened much later.
 */
const FRESH_MS = 2 * 60 * 1000;

/** The screen that carries the journey on. */
export type JourneyNext = 'code' | 'birth';

let held: { journey: Journey; next: JourneyNext; at: number } | null = null;

export function holdJourney(journey: Journey, next: JourneyNext): void {
  held = { journey, next, at: Date.now() };
}

export function releaseJourney(): void {
  held = null;
}

/** The journey `next` carries on, if one was just left for it. */
export function heldJourney(next: JourneyNext): Journey | undefined {
  if (!held || held.next !== next || Date.now() - held.at > FRESH_MS) return undefined;
  return { ...held.journey, carriedOn: true };
}
