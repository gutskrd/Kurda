/**
 * Reactions on posts: the same six as on a day, with the same kept faces (roj-faces.ts). A post is often for everybody, and
 * a face still is not: the post's writer and the person's own friends see it, and everybody else gets the emoji and the
 * number, so nobody's face is collected by strangers.
 */
import type { RojMark, RojReacted, RojReactionPut } from './roj-faces.js';
import { ROJ_REACTIONS } from './roj-faces.js';
import type { RojSeenBy } from './roj.js';

/** What a like stands for, from before posts had reactions or from an app that knows only likes. */
export const LIKE_REACTION = ROJ_REACTIONS[0];

/** How many rounds stand on a post at most; past them the last says how many more there are. */
export const POST_REACTED_SHOWN = 3;

/** How many people the list behind them names at most, the newest first. */
export const POST_REACTORS_SHOWN = 100;

/**
 * Other people's reactions on a post, as one reader gets them: how many there are, and a few to show. Those of people the
 * reader is told about come first, the newest first, then the emoji used most.
 */
export interface PostReacted {
  count: number;
  latest: RojReacted[];
}

/** The reader's part in a post's reactions, and everybody else's; sent with its likes, which count the same reactions. */
export interface PostReactionsView {
  reaction: RojMark | null;
  /** the reader's own face behind it, once it may be shown */
  reactionFace: string | null;
  reacted: PostReacted;
}

/** What `GET /posts/:type/:id/reactions` answers: the people the reader is told about, and every reaction counted. */
export interface PostReactors {
  people: RojSeenBy[];
  marks: Array<{ reaction: RojMark; count: number }>;
}

/** What `PUT /posts/:type/:id/reaction` answers. */
export type PostReactionPut<Engagement> = RojReactionPut & { engagement: Engagement };
