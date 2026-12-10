/**
 * What today's reward offers in the daily view (GET /me/today, as GET /rewards/daily says it). The daily Zêr is a Hevalo+
 * member's; everyone claims the day's gems for the garden and a small gift in the gift bag. Pure, so its states are
 * pinned by tests.
 */

export interface DailyStatus {
  canClaim: boolean;
  claimableDay: number;
  reward: number;
  schedule: number[];
  alreadyClaimedToday: boolean;
  cycleDay: number;
  /** A lesson or practice session was finished today, which a claim needs. Absent on older responses. */
  learnedToday?: boolean;
  /** The learner has the daily Zêr (a Hevalo+ member); absent on older responses, which gave it to everyone. */
  member?: boolean;
  /** The garden's gems a claim now pays everyone, and the whole cycle's; absent on a server without gems. */
  gewher?: number;
  gewherSchedule?: number[];
}

/** What POST /rewards/daily/claim answers with, as much of it as the card shows. */
export interface DailyClaim {
  reward: number;
  /** The small gift the day put in the gift bag, for everyone; null when the bag was full, absent from an older server. */
  bagGift?: { sku: string; name: string; assetUrl: string | null } | null;
  /** The gems the claim paid, and the learner's gems afterwards; absent on a server without gems. */
  gewher?: number;
  gewherBalance?: number;
  member?: boolean;
  /** Whether this account may be told what Hevalo+ adds: a known adult only. Absent means no. */
  nudges?: boolean;
}

/** Whether this learner has the daily Zêr to show at all. */
export function hasDailyZer(status: Pick<DailyStatus, 'member'>): boolean {
  return status.member !== false;
}

/**
 * - `claim`: today's reward can be taken.
 * - `learnFirst`: not claimed and nothing learned today, so the card asks for a lesson first.
 * - `claimed`: taken today.
 */
export type DailyAction = 'claim' | 'learnFirst' | 'claimed';

export function dailyAction(status: DailyStatus): DailyAction {
  if (status.canClaim) return 'claim';
  // Explicitly false only: an older server sends no learnedToday at all.
  if (!status.alreadyClaimedToday && status.learnedToday === false) return 'learnFirst';
  return 'claimed';
}

export type CellState = 'claimed' | 'today' | 'upcoming';

/** One day of the seven. Until today is claimed, today's cell is marked and earlier days in the cycle are done. */
export function cellState(status: DailyStatus, day: number): CellState {
  if (dailyAction(status) !== 'claimed') {
    if (day < status.claimableDay) return 'claimed';
    if (day === status.claimableDay) return 'today';
    return 'upcoming';
  }
  return day <= status.cycleDay ? 'claimed' : 'upcoming';
}

const claimedListeners = new Set<() => void>();

/** Today's reward was claimed: a balance shown on another tab (Learn's bar) reads it again. */
export function dailyClaimed(): void {
  for (const l of claimedListeners) l();
}

/** Hear about claims. Returns how to stop. */
export function onDailyClaimed(listener: () => void): () => void {
  claimedListeners.add(listener);
  return () => {
    claimedListeners.delete(listener);
  };
}
