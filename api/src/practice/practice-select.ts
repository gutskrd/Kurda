/**
 * Pure practice item selection. Due items come first; when too few are due, the session is padded with the learner's
 * weakest known words so a review is still worth doing.
 */

import { PRACTICE_SESSION_SIZE } from '@kurda/shared';

/** One session's size, shared with the apps, which send at most this many items of their own (lesson-player.ts). */
export const PRACTICE_TARGET = PRACTICE_SESSION_SIZE;
export const PRACTICE_MIN = 4;

export interface SelectOptions {
  target?: number;
  min?: number;
}

export function selectPracticeItems(
  due: string[],
  weak: string[],
  { target = PRACTICE_TARGET, min = PRACTICE_MIN }: SelectOptions = {},
): string[] {
  // enough genuinely-due items → just take them (capped)
  if (due.length >= min) return dedupe(due).slice(0, target);
  // too few due → pad with weakest known words up to the target
  return dedupe([...due, ...weak]).slice(0, target);
}

function dedupe(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * A warm-up for a learner back after a gap: what they know best first, so it opens with a win, then a little from every
 * unit they reached (`spread`, round by round across units), so it also shows where they stand. Never more than `size`.
 */
export function warmupItems(known: string[], spread: string[], size: number): string[] {
  return dedupe([...known, ...spread]).slice(0, size);
}

/** How many of a warm-up's items are the best-known ones it opens with: about half. */
export function warmupKnownCount(size: number): number {
  return Math.ceil(size / 2);
}
