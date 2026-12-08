/**
 * Reactions on chat messages, in direct chats and groups: the six emoji anyone can put on a message, one each, and how a
 * message's chips are counted and kept current as reactions come and go. Kept here so the API and both apps agree on
 * the set and its order.
 */

/** The reactions on offer, in the order the picker and the chips show them. */
export const MESSAGE_REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🙏'] as const;
export type MessageReaction = (typeof MESSAGE_REACTIONS)[number];

export function isMessageReaction(value: unknown): value is MessageReaction {
  return typeof value === 'string' && (MESSAGE_REACTIONS as readonly string[]).includes(value);
}

/** One chip under a message: an emoji, how many people put it there, and whether the reader is one of them. */
export interface MessageReactionCount {
  emoji: MessageReaction;
  count: number;
  mine: boolean;
}

/** What a message carries besides its words once it can be reacted to and unsent; absent from an API older than both. */
export interface MessageReactionExtras {
  /** the chips, in the set's order; empty when nobody reacted */
  reactions?: MessageReactionCount[];
  /** its writer took it back: the words are gone, and the apps show a quiet line in its place */
  unsent?: boolean;
}

/**
 * Chips from counted rows, in the set's order, so they never jump about as counts change. Rows for an emoji outside the
 * set, which an older row could hold, are left out.
 */
export function orderReactions(rows: readonly { emoji: string; count: number; mine: boolean }[]): MessageReactionCount[] {
  return MESSAGE_REACTIONS.flatMap((emoji) => {
    const found = rows.filter((r) => r.emoji === emoji && r.count > 0);
    if (found.length === 0) return [];
    return [{ emoji, count: found.reduce((n, r) => n + r.count, 0), mine: found.some((r) => r.mine) }];
  });
}

/** One person's reaction on a message changing: what they had (`was`) and what they have now, null for none. */
export interface ReactionChange {
  was: MessageReaction | null;
  now: MessageReaction | null;
  /** the change is the reader's own, from this device or another of theirs */
  mine: boolean;
}

/**
 * A message's chips after one change. The reader's own change is placed from the chips themselves rather than `was`, so
 * the same change arriving twice (shown at the tap, then echoed live from the server) counts once.
 */
export function applyReaction(list: readonly MessageReactionCount[] | undefined, change: ReactionChange): MessageReactionCount[] {
  const rows = (list ?? []).map((r) => ({ ...r }));
  const was = change.mine ? (rows.find((r) => r.mine)?.emoji ?? null) : change.was;
  if (was === change.now) return orderReactions(rows);
  if (was) {
    const chip = rows.find((r) => r.emoji === was);
    if (chip) {
      chip.count -= 1;
      if (change.mine) chip.mine = false;
    }
  }
  if (change.now) {
    const chip = rows.find((r) => r.emoji === change.now);
    if (chip) {
      chip.count += 1;
      if (change.mine) chip.mine = true;
    } else {
      rows.push({ emoji: change.now, count: 1, mine: change.mine });
    }
  }
  return orderReactions(rows);
}

/** The reader's own reaction on a message, or null. */
export function myReaction(list: readonly MessageReactionCount[] | undefined): MessageReaction | null {
  return list?.find((r) => r.mine)?.emoji ?? null;
}

/** What a tap on `emoji` asks for: the same one again takes it off, another replaces it. */
export function toggledReaction(list: readonly MessageReactionCount[] | undefined, emoji: MessageReaction): MessageReaction | null {
  return myReaction(list) === emoji ? null : emoji;
}
