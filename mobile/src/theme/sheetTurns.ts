import { useEffect, useId, useSyncExternalStore } from 'react';

/**
 * Sheets that open by themselves (an update on offer, the policy to agree to again, a warning, refreshed items, a
 * kept streak) take turns, the most important first: on a phone only one sheet can be up at a time, and two arriving
 * at once would stack or lose one. The next one waits a breath after the last has gone, so it never rises through it.
 */

/** Which goes first when several want the screen at once; a lower rank goes sooner. */
export const SHEET_RANK = { reconsent: 0, humanCheck: 1, warning: 2, update: 3, refreshed: 4, keptStreak: 5 } as const;

/** The pause between one sheet leaving and the next rising: its slide out and the window's fade. */
export const SHEET_GAP_MS = 600;

const wanting = new Map<string, number>();
let holder: string | null = null;
let resting: ReturnType<typeof setTimeout> | null = null;
// Given the screen in this same moment, before it could show: a more important one arriving with it still goes first.
let fresh = false;
let leftAt = -Infinity;
const listeners = new Set<() => void>();

function next(): string | null {
  let best: string | null = null;
  let rank = Infinity;
  for (const [id, r] of wanting) {
    if (r < rank) {
      best = id;
      rank = r;
    }
  }
  return best;
}

function decide(): void {
  if (resting) return;
  if (holder && wanting.has(holder)) {
    const best = next();
    if (!fresh || best === holder) return;
    holder = best;
    listeners.forEach((l) => l());
    return;
  }
  if (holder) leftAt = Date.now();
  holder = null;
  const best = next();
  // One that has only just gone is still leaving: the next rises once it has.
  const wait = leftAt + SHEET_GAP_MS - Date.now();
  if (best && wait > 0) {
    resting = setTimeout(() => {
      resting = null;
      decide();
    }, wait);
  } else if (best) {
    holder = best;
    fresh = true;
    queueMicrotask(() => {
      fresh = false;
    });
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Whether the calling sheet may show now. `wants` is whether it would show with nothing else about; it is given the
 * screen when nothing more important is waiting and no other sheet is up, and keeps it until it no longer wants it.
 */
export function useSheetTurn(rank: number, wants: boolean): boolean {
  const id = useId();
  useEffect(() => {
    if (!wants) return;
    wanting.set(id, rank);
    decide();
    return () => {
      wanting.delete(id);
      decide();
    };
  }, [id, rank, wants]);
  const mine = useSyncExternalStore(
    subscribe,
    () => holder === id,
    () => holder === id,
  );
  return wants && mine;
}

/** Forgets every turn, for tests. */
export function resetSheetTurns(): void {
  wanting.clear();
  holder = null;
  fresh = false;
  leftAt = -Infinity;
  if (resting) clearTimeout(resting);
  resting = null;
}
