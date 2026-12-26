import type { Executor } from '../moderation/tx.js';
import { ADULT_TAGS, cleanPostTags, type PostTag } from '@kurda/shared';
import { notKnownAdultSql } from '../users/age.js';

/**
 * Posts that ask people to meet (shared post-tags.ts `ADULT_TAGS`) are between adults: only a known adult can put the tag
 * on a post, and such a post is shown only to its writer and to known adults. A minor, a guest and an account of unknown
 * age never find one, also not from a friend.
 */

const ASKS_TO_MEET = (post: string): string => `${post}.tags && ARRAY[${ADULT_TAGS.map((tag) => `'${tag}'`).join(', ')}]`;

/** SQL, beside `writtenForSql` wherever posts are listed: `viewer` may see the written post `post` whatever its tags. */
export const grownUpsSql = (post: string, viewer: string): string =>
  `(NOT ${ASKS_TO_MEET(post)} OR ${post}.author_id IS NOT DISTINCT FROM ${viewer}
    OR EXISTS (SELECT 1 FROM users gu WHERE gu.id = ${viewer} AND NOT ${notKnownAdultSql('gu')}))`;

/** The same for one post opened by its link, which a visitor of the website without an account may read, as any page there. */
export const linkedGrownUpsSql = (post: string, viewer: string): string => `(${viewer} IS NULL OR ${grownUpsSql(post, viewer)})`;

/** SQL: `post` asks people to meet, for a list that cannot tell who reads it. */
export const asksToMeetSql = ASKS_TO_MEET;

/** The tags a post of `authorId` gets: the known ones among those sent, without those only a known adult can use. */
export async function tagsFrom(db: Executor, authorId: string, sent: readonly string[] | undefined): Promise<PostTag[]> {
  const tags = cleanPostTags(sent);
  const theirs = tags.filter((tag) => !ADULT_TAGS.includes(tag));
  if (theirs.length === tags.length) return tags;
  const adult = await db.query(`SELECT 1 FROM users u WHERE u.id = $1 AND NOT ${notKnownAdultSql('u')}`, [authorId]);
  return adult.rowCount ? tags : theirs;
}
