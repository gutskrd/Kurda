/**
 * Who may answer a post: reply to it in its thread, or quote it in a post of their own. Hevalo's circle is friends, so a
 * post is open to anyone, to its author's friends, or to its author alone. The API enforces the rule on every reply and
 * quote, and sends each reader whether they may (`canReply`), so the apps never offer what the server would refuse.
 */

import { inOneRun } from './post-pages.js';

export const REPLY_RULES = ['anyone', 'friends', 'author'] as const;
export type ReplyRule = (typeof REPLY_RULES)[number];
export const DEFAULT_REPLY_RULE: ReplyRule = 'anyone';

export function isReplyRule(value: unknown): value is ReplyRule {
  return typeof value === 'string' && (REPLY_RULES as readonly string[]).includes(value);
}

/** Whether someone may reply to or quote a post under `rule`; its author always may. */
export function mayAnswer(rule: ReplyRule, who: { isAuthor: boolean; isFriend: boolean }): boolean {
  if (who.isAuthor) return true;
  if (rule === 'friends') return who.isFriend;
  return rule === 'anyone';
}

/** Someone shown on a quoted post, as on a wall card. */
export interface QuotedAuthor {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  /** present while the account is suspended and what it shared was kept, as on a wall card's byline */
  unavailable?: true;
  /** present while they are a Hevalo+ member, whose seal stands after their name */
  member?: true;
}

/**
 * The post a post quotes, as a small card inside it (`quoted` on a post and on a wall card). `gone` stands in when the
 * quoted post was taken down, or this reader may not see it (a block, or a minor's post read by a stranger), so the
 * quote says so rather than vanishing. A quote inside a quoted post is not carried: one level shows.
 */
export type PostQuoteView =
  | {
      gone: false;
      id: string;
      author: QuotedAuthor;
      /** the others who made it with its author; absent for one person's */
      makers?: QuotedAuthor[];
      kind: 'gotin' | 'story' | 'poem';
      title: string | null;
      /** the start of its words, cut for the small card */
      excerpt: string;
      /** its first picture others can see, for a thumbnail */
      image: { url: string; alt: string | null; width: number | null; height: number | null } | null;
      /** how many pictures it has in all, for a "+3" on the thumbnail */
      pictures: number;
      /** it carries a poll, so the card can say so */
      poll: boolean;
      /** the length of its writer's voice; null where it has none others may hear, absent from an older server */
      voice?: { ms: number } | null;
      /** ISO time it was published */
      at: string;
    }
  | { gone: true; id: string };

/** The longest excerpt a quoted card carries, in characters, cut at a word where it can be. */
export const QUOTE_EXCERPT_MAX = 280;

/** A post's words cut for a quoted card: whole when short, otherwise to the last space before the limit, with an ellipsis. */
export function quoteExcerpt(body: string): string {
  const text = inOneRun(body).trim();
  if (text.length <= QUOTE_EXCERPT_MAX) return text;
  const cut = text.slice(0, QUOTE_EXCERPT_MAX);
  const space = cut.lastIndexOf(' ');
  return `${(space > QUOTE_EXCERPT_MAX * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
