/**
 * Reactions on chat messages, in direct chats and groups, one a person: the same six as on a day, with the same kept faces
 * (roj-faces.ts), a face taken on the spot, and three emoji without a face, for sad news and for thanks. How a message's
 * reactions are counted and kept current is here too, so the API and both apps agree.
 */
import { ROJ_MARKS, ROJ_REACTIONS, ROJ_NOW, type NewRojReaction, type RojReacted, type RojReactionPut } from './roj-faces.js';
import type { RojPerson } from './roj.js';

/** The three that nobody makes a face for. */
export const PLAIN_REACTIONS = ['❤️', '😢', '🙏'] as const;

/** Every emoji on offer, in the order they stand. */
export const MESSAGE_REACTIONS = [...ROJ_REACTIONS, ...PLAIN_REACTIONS] as const;
export type MessageReaction = (typeof MESSAGE_REACTIONS)[number];

/** Those, and a face taken on the spot. */
export const MESSAGE_MARKS = [...ROJ_MARKS, ...PLAIN_REACTIONS] as const;
export type MessageMark = (typeof MESSAGE_MARKS)[number];

export function isMessageMark(value: unknown): value is MessageMark {
  return typeof value === 'string' && (MESSAGE_MARKS as readonly string[]).includes(value);
}

/** One reaction under a message: how many people gave it, and whether the reader is one of them. */
export interface MessageReactionCount {
  emoji: MessageMark;
  count: number;
  mine: boolean;
}

/** A reaction with the face behind it, null for the emoji alone. */
export type MessageReacted = RojReacted<MessageMark>;

/** A face standing under a message, and whose it is. */
export interface MessageFace extends MessageReacted {
  userId: string;
}

/** Somebody who reacted to a message, as `GET …/reactions` names them. */
export interface MessageReactor {
  user: RojPerson;
  reacted: MessageReacted;
}

/** What `PUT …/reaction` on a message takes, and what it answers. */
export type NewMessageReaction = NewRojReaction<MessageMark>;
export interface MessageReactionPut extends RojReactionPut<MessageMark> {
  reactions: MessageReactionCount[];
  faces: MessageFace[];
}

/** What a message carries besides its words once it can be reacted to and unsent; absent from an API older than both. */
export interface MessageReactionExtras {
  /** how often each was given, in the set's order; empty when nobody reacted */
  reactions?: MessageReactionCount[];
  /** the reader's own face and the newest few others they may see, the newest first */
  faces?: MessageFace[];
  /** its writer took it back: the words are gone, and the apps show a quiet line in its place */
  unsent?: boolean;
}

/** How many rounds stand under a message, and so how many faces of others come with it. */
export const MESSAGE_FACES_SHOWN = 3;

/** How many people the list behind them names. */
export const MESSAGE_REACTORS_SHOWN = 100;

/**
 * Counts from counted rows, in the set's order, so they never jump about as they change. Rows for an emoji outside the
 * set, which an older row could hold, are left out.
 */
export function orderReactions(rows: readonly { emoji: string; count: number; mine: boolean }[]): MessageReactionCount[] {
  return MESSAGE_MARKS.flatMap((emoji) => {
    const found = rows.filter((r) => r.emoji === emoji && r.count > 0);
    if (found.length === 0) return [];
    return [{ emoji, count: found.reduce((n, r) => n + r.count, 0), mine: found.some((r) => r.mine) }];
  });
}

/** One person's reaction on a message changing: what they had (`was`) and what they have now, null for none. */
export interface ReactionChange {
  was: MessageMark | null;
  now: MessageMark | null;
  /** the change is the reader's own, from this device or another of theirs */
  mine: boolean;
}

/**
 * A message's counts after one change. The reader's own change is placed from the counts themselves rather than `was`, so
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

/** The faces under a message after `userId` reacted with `now`, or took it off; without a face there is none of theirs. */
export function applyFace(list: readonly MessageFace[] | undefined, userId: string, now: MessageReacted | null): MessageFace[] {
  const others = (list ?? []).filter((f) => f.userId !== userId);
  return now?.face ? [{ ...now, userId }, ...others] : others;
}

/** The reader's own reaction on a message, or null. */
export function myReaction(list: readonly MessageReactionCount[] | undefined): MessageMark | null {
  return list?.find((r) => r.mine)?.emoji ?? null;
}

/** What a tap on `emoji` asks for: the same one again takes it off, another replaces it. */
export function toggledReaction<M extends MessageMark>(list: readonly MessageReactionCount[] | undefined, emoji: M): M | null {
  return myReaction(list) === emoji ? null : emoji;
}

/** The rounds under a message, and how many people reacted in all. */
export interface MessagePile {
  count: number;
  rounds: MessageReacted[];
}

/**
 * The few rounds under a message, one a person, for everybody who reacted: the faces first, then the emoji, every kind once
 * and the ones given most first before any comes again. A face taken on the spot that is not here to be shown is the reader's
 * own, still being checked, and stands as itself.
 */
export function messagePile(reactions: readonly MessageReactionCount[] | undefined, faces: readonly MessageFace[] | undefined): MessagePile {
  const rows = reactions ?? [];
  const left = new Map(rows.map((r) => [r.emoji, r.count]));
  const rounds: MessageReacted[] = [];
  const take = (round: MessageReacted): void => {
    const n = left.get(round.reaction) ?? 0;
    if (n <= 0 || rounds.length >= MESSAGE_FACES_SHOWN) return;
    left.set(round.reaction, n - 1);
    rounds.push(round);
  };
  for (const { reaction, face, faceId } of faces ?? []) take({ reaction, face, faceId });
  const kinds = rows.map((r) => r.emoji).sort((a, b) => (left.get(b) ?? 0) - (left.get(a) ?? 0));
  for (let turn = 0; turn < MESSAGE_FACES_SHOWN; turn += 1) {
    for (const reaction of kinds) take({ reaction, face: null, faceId: null });
  }
  return { count: rows.reduce((n, r) => n + r.count, 0), rounds };
}

/** Whether `mark` can have a face behind it. */
export function hasFace(mark: MessageMark): mark is (typeof ROJ_MARKS)[number] {
  return mark === ROJ_NOW || (ROJ_REACTIONS as readonly string[]).includes(mark);
}
