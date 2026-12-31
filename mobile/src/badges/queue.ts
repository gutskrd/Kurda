import { badgeDef, type BadgeTierKey, type BadgeUnlockedEvent, type UnseenBadge } from '@kurda/shared';

/**
 * The badges waiting to be celebrated, each once. Unlocks arrive from `badge_unlocked` on the
 * realtime channel and from `GET /me/badges/unseen` at launch, and the same unlock can come both ways, so a badge
 * at a tier is one entry. A higher tier of a waiting badge replaces it, so two tiers earned together celebrate
 * once.
 */
export interface PendingBadge {
  key: string;
  tier: number;
  tierKey: BadgeTierKey | null;
  secret: boolean;
}

export function fromEvent(e: BadgeUnlockedEvent): PendingBadge {
  return { key: e.key, tier: e.tier, tierKey: e.tierKey, secret: e.secret };
}

export function fromUnseen(u: UnseenBadge): PendingBadge {
  return { key: u.key, tier: u.tier, tierKey: u.tierKey, secret: u.secret };
}

/** The queue with `items` added: one entry per badge, at its highest tier, in arrival order. */
export function enqueue(queue: readonly PendingBadge[], items: readonly PendingBadge[], seen: ReadonlySet<string>): PendingBadge[] {
  const out = [...queue];
  for (const item of items) {
    if (seen.has(seenId(item))) continue;
    const at = out.findIndex((q) => q.key === item.key);
    if (at === -1) out.push(item);
    else if (item.tier > out[at]!.tier) out[at] = item;
  }
  return out;
}

/** The highest badge first, then in the order they came. One without tiers stands with gold, as its medal does. */
export function highestFirst(queue: readonly PendingBadge[]): PendingBadge[] {
  const rank = (b: PendingBadge): number => ((badgeDef(b.key)?.tiers.length ?? 1) > 1 ? b.tier : 3);
  return [...queue].sort((a, b) => rank(b) - rank(a));
}

/** The queue once `shown` were celebrated; a higher tier that came meanwhile still waits. */
export function without(queue: readonly PendingBadge[], shown: readonly PendingBadge[]): PendingBadge[] {
  return queue.filter((q) => !shown.some((s) => s.key === q.key && s.tier >= q.tier));
}

/** What marks an unlock as already celebrated in this session. */
export function seenId(b: Pick<PendingBadge, 'key' | 'tier'>): string {
  return `${b.key}#${b.tier}`;
}
