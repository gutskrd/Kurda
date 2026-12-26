/**
 * Answering a friend's day with your own face. There are six reactions, and each can be a picture of you making it: taken
 * once, kept, and used again with one tap. A face can also be taken on the spot, for one day alone. Whoever does not want
 * to show a face sends the emoji as it is. Only the friend whose day it is sees them, so nobody is compared with anyone.
 * Posts take the same reactions, and show the faces to a few (post-reactions.ts); so do chat messages, with three more
 * (chat-reactions.ts), which is why a mark's type can be given here.
 */

/** The six, in the order they stand. */
export const ROJ_REACTIONS = ['😍', '✌️', '👍', '😃', '😲', '😂'] as const;
export type RojReaction = (typeof ROJ_REACTIONS)[number];

/** A face taken on the spot, which stands for no emoji and goes with the day. */
export const ROJ_NOW = 'now';
export type RojMark = RojReaction | typeof ROJ_NOW;
export const ROJ_MARKS = [...ROJ_REACTIONS, ROJ_NOW] as const;

export function isRojReaction(value: unknown): value is RojReaction {
  return typeof value === 'string' && (ROJ_REACTIONS as readonly string[]).includes(value);
}

/** One of the reader's own kept faces (`GET /roj/faces`), at most one for each reaction. */
export interface RojFace {
  id: string;
  reaction: RojReaction;
  picture: string | null;
  /** a person is looking at it, and until then friends get the emoji alone */
  checking: boolean;
}

/** What `PUT /roj/:id/reaction` takes: null takes it off, and a picture is kept as the face for that emoji, or for `now` used this once. */
export interface NewRojReaction<Mark extends string = RojMark> {
  emoji: Mark | null;
  /** the key its upload answered with; needed for `now` */
  pictureKey?: string;
  /** the emoji alone, though a face is kept for it */
  plain?: boolean;
}

/** And what it answers. */
export interface RojReactionPut<Mark extends string = RojMark> {
  reaction: Mark | null;
  /** the reader's own face behind it */
  reactionFace: string | null;
  /** a person looks at the picture first, and until then the friend gets the emoji alone, or nothing for `now` */
  checking: boolean;
  /** the face kept for that emoji, when the picture made or changed one */
  kept: RojFace | null;
}

/** A friend's reaction as the owner of the day gets it: `face` is null for the emoji alone. */
export interface RojReacted<Mark extends string = RojMark> {
  reaction: Mark;
  face: string | null;
  /** names the face in a report */
  faceId: string | null;
}

/** How many of the newest reactions stand on the owner's own day. */
export const ROJ_REACTED_SHOWN = 3;
