/**
 * Mentions (shared mentions.ts): who a written "@name" stands for, who may be mentioned by whom, and telling them.
 *
 * A name is looked up when the text is written and kept with the place it stands in. Whether it counts is asked again at
 * every read, so closing yourself to mentions, a block or the end of a friendship turns old names back into plain text.
 */
import type pg from 'pg';
import { mentionNames, type Mention, type MentionPerson, type MentionPlace, type MentionRule } from '@kurda/shared';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { escapeLike } from '../db/like.js';
import { notBlockedSql } from '../friends/blocked.js';
import { availableSql } from '../moderation/availability.js';
import { afterCommit, type Executor } from '../moderation/tx.js';
import { switchedOffSql } from '../parental/supervision.js';
import type { Notification } from '../push/service.js';
import { postOpenSql } from '../library/readable.js';
import { noticeText } from '../push/texts.js';
import { areFriendsSql, asksFirstSql, type BirthColumns, closedHereSql, commentedForSql, followsSql, isKnownAdultRow, notKnownAdultSql, shownToSql, writtenForSql } from '../users/age.js';
import { unseenByOthersSql } from '../users/kind.js';
import { FOLDED_NAME, FOLDED_USERNAME, foldForm } from './folded.js';

/** Where a place's rows point. */
const COLUMN: Record<MentionPlace, string> = {
  bio: 'bio_of',
  post: 'post_id',
  image: 'image_id',
  comment: 'comment_id',
  image_comment: 'image_comment_id',
  message: 'message_id',
  group_message: 'group_message_id',
};

/** SQL: the user behind `u` is in the chat the message `id` belongs to. Its people may mention each other whatever their ages. */
const inChatSql = (place: MentionPlace, id: string): string => {
  if (place === 'message') return `EXISTS (SELECT 1 FROM dm_messages c WHERE c.id = ${id} AND u.id IN (c.user_lo, c.user_hi))`;
  if (place === 'group_message') return `EXISTS (SELECT 1 FROM group_messages c JOIN group_members cm ON cm.group_id = c.group_id AND cm.user_id = u.id WHERE c.id = ${id})`;
  return 'false';
};

/**
 * SQL: the user behind `u` can be mentioned by `by`. Their own rule first; strangers mention each other only as known adults,
 * so nobody under 18, or whose age is not on record, is a name for a stranger to find or to call.
 */
function mentionableSql(by: string, inChat = 'false'): string {
  return `(u.id <> ${by} AND u.deleted_at IS NULL AND u.mention_rule <> 'nobody' AND ${availableSql('u')} AND NOT ${unseenByOthersSql('u')}
       AND NOT ${closedHereSql('u', 'friends')} AND ${notBlockedSql('u.id', by)}
       AND (${areFriendsSql('u.id', by)}
            OR (u.mention_rule = 'everyone'
                AND (${inChat}
                     OR (u.profile_visibility <> 'nobody' AND NOT ${notKnownAdultSql('u')}
                         AND EXISTS (SELECT 1 FROM users w WHERE w.id = ${by} AND NOT ${notKnownAdultSql('w')}))))))`;
}

/** Who may mention this person, as it holds now: strangers never do somebody under 18, or of unknown age. */
export function mentionRuleNow(row: BirthColumns & { mention_rule: MentionRule }): MentionRule {
  return row.mention_rule === 'everyone' && !isKnownAdultRow(row) ? 'friends' : row.mention_rule;
}

/**
 * Keeps who the names in `text` stand for, for a text just written or edited by `by`. A name already kept there stays with
 * the person it stood for, taken out or not; names that stand for nobody `by` may mention are left as text.
 */
export async function saveMentions(db: Executor, place: MentionPlace, id: string, by: string, ...text: Array<string | null | undefined>): Promise<void> {
  const names = mentionNames(text.join('\n'));
  if (names.length === 0) return;
  const column = COLUMN[place];
  await db.query(
    `INSERT INTO mentions (${column}, user_id, by_id, name)
     SELECT $1::uuid, u.id, $2::uuid, lower(u.username::text)
       FROM users u
      WHERE u.username = ANY($3::citext[]) AND ${mentionableSql('$2::uuid', inChatSql(place, '$1::uuid'))}
        AND NOT EXISTS (SELECT 1 FROM mentions k WHERE k.${column} = $1::uuid AND k.name = lower(u.username::text))
     ON CONFLICT (${column}, user_id) WHERE ${column} IS NOT NULL DO UPDATE SET name = excluded.name`,
    [id, by, names],
  );
}

/** A text to look for mentions in: the id of its place, and its words. */
export interface Written {
  id: string;
  text: ReadonlyArray<string | null | undefined> | string | null | undefined;
}

/**
 * The people these texts mention, by place id, as `viewer` may see them: a text without any has no entry. Asks nothing of
 * the database when no text calls a name.
 */
export async function mentionsIn(db: Executor, place: MentionPlace, texts: readonly Written[], viewer: string | null): Promise<Map<string, Mention[]>> {
  const named = texts.filter((t) => (typeof t.text === 'string' ? t.text.includes('@') : t.text?.some((words) => words?.includes('@'))));
  const found = new Map<string, Mention[]>();
  if (named.length === 0) return found;
  const column = COLUMN[place];
  const inChat = inChatSql(place, `m.${column}`);
  const rows = await db.query<{ at: string; name: string; user_id: string }>(
    `SELECT m.${column} AS at, m.name, m.user_id
       FROM mentions m JOIN users u ON u.id = m.user_id
      WHERE m.${column} = ANY($1::uuid[]) AND m.gone_at IS NULL AND ${mentionableSql('m.by_id', inChat)}
        AND (${inChat} OR ${shownToSql('u', '$2::uuid')}) AND ${notBlockedSql('u.id', '$2::uuid')}
      ORDER BY m.created_at, m.name`,
    [named.map((t) => t.id), viewer],
  );
  for (const r of rows.rows) found.set(r.at, [...(found.get(r.at) ?? []), { name: r.name, userId: r.user_id }]);
  return found;
}

/** Something written, with whom it mentions; left out where it mentions nobody. */
export type WithMentions<T> = T & { mentions?: Mention[] };

/** `items` as `viewer` reads them, each with the people its words mention. */
export async function withMentions<T extends { id: string }>(
  db: Executor,
  place: MentionPlace,
  items: readonly T[],
  words: (item: T) => Written['text'],
  viewer: string | null,
): Promise<Array<WithMentions<T>>> {
  const found = await mentionsIn(db, place, items.map((item) => ({ id: item.id, text: words(item) })), viewer);
  return items.map((item) => (found.has(item.id) ? { ...item, mentions: found.get(item.id)! } : item));
}

/**
 * Takes `user`'s own name out of one place, or puts it back. False when nobody mentions them there, or for a message,
 * which its writer unsends.
 */
export async function showMention(db: Executor, user: string, place: MentionPlace, id: string, shown: boolean): Promise<boolean> {
  const res = await db.query(
    `UPDATE mentions SET gone_at = CASE WHEN $3 THEN NULL ELSE COALESCE(gone_at, now()) END WHERE ${COLUMN[place]} = $1 AND user_id = $2`,
    [id, user, shown],
  );
  return (res.rowCount ?? 0) > 0;
}

/** How many people are offered while an "@" is typed. */
const OFFERED = 8;
/** The shortest typed name strangers are looked up by, so one letter does not list members. */
const STRANGERS_FROM = 2;

export interface MentionAsk {
  /** What follows the "@" so far. */
  query: string;
  /** A group's chat, where its members are offered. */
  group?: string | null;
  /** The other person of a chat, where nobody else is offered once one of the two may be under 18 (chat/contact.ts). */
  other?: string | null;
}

/** Who `by` could mean by what they typed: friends first, then who they follow, then any adult whose name starts so. */
export async function mentionPeople(db: Executor, by: string, ask: MentionAsk, publicUrl: PublicUrl): Promise<MentionPerson[]> {
  const typed = foldForm(ask.query).trim();
  const starts = `${FOLDED_USERNAME} LIKE $2 || '%' OR ${FOLDED_NAME} LIKE $2 || '%' OR ${FOLDED_NAME} LIKE '% ' || $2 || '%'`;
  // Only somebody the asker has a chat with, so an id alone names nobody.
  const inChat = ask.group
    ? 'EXISTS (SELECT 1 FROM group_members cm WHERE cm.group_id = $3::uuid AND cm.user_id = u.id)'
    : ask.other
      ? `(u.id = $3::uuid AND (${areFriendsSql('u.id', '$1::uuid')} OR EXISTS (SELECT 1 FROM dm_messages d
            WHERE d.user_lo = LEAST($1::uuid, $3::uuid) AND d.user_hi = GREATEST($1::uuid, $3::uuid))))`
      : 'false';
  const chat = ask.group ?? ask.other ?? null;
  const young = `EXISTS (SELECT 1 FROM users y WHERE y.id IN ($1::uuid, $3::uuid) AND ${notKnownAdultSql('y')})`;
  // a group's own people, and only for one of them
  const around = ask.group
    ? `${inChat} AND EXISTS (SELECT 1 FROM group_members me WHERE me.group_id = $3::uuid AND me.user_id = $1::uuid)`
    : ask.other
      ? `(${inChat} OR NOT ${young})`
      : '$3::uuid IS NULL';
  const known = `(u.id IN (SELECT CASE WHEN f.user_lo = $1::uuid THEN f.user_hi ELSE f.user_lo END FROM friendships f
                            WHERE (f.user_lo = $1::uuid OR f.user_hi = $1::uuid) AND (f.status = 'accepted' OR f.requested_by = $1::uuid)) OR ${inChat})`;
  const rows = await db.query<{ id: string; username: string; display_name: string | null; profile_photo_key: string | null; selected_avatar_key: string | null }>(
    `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
       FROM users u
      WHERE ${typed.length >= STRANGERS_FROM ? 'true' : known} AND ($2 = '' OR ${starts}) AND ${around} AND ${mentionableSql('$1::uuid', inChat)}
      ORDER BY ${chat ? `${inChat} DESC,` : ''} (${FOLDED_USERNAME} = $4) DESC, ${areFriendsSql('u.id', '$1::uuid')} DESC, (${known}) DESC,
               (SELECT max(l.created_at) FROM mentions l WHERE l.by_id = $1::uuid AND l.user_id = u.id) DESC NULLS LAST, length(u.username::text), u.username
      LIMIT ${OFFERED}`,
    [by, escapeLike(typed), chat, typed],
  );
  return rows.rows.map((r) => ({
    userId: r.id,
    username: r.username,
    displayName: r.display_name,
    avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
  }));
}

/** The places whose people are told. A chat message tells of itself. */
export type ToldPlace = 'bio' | 'post' | 'image' | 'comment' | 'image_comment';

/** One place as telling reads it: its words, the post it is or stands under, whose that is, and whether others can open it. */
const SPOT: Record<ToldPlace, string> = {
  bio: `SELECT u.bio AS text, NULL::uuid AS post, NULL::uuid AS comment, u.id AS owner, u.deleted_at IS NULL AS live FROM users u WHERE u.id = $1`,
  post: `SELECT concat_ws(E'\\n', p.title, p.body) AS text, p.id AS post, NULL::uuid AS comment, p.author_id AS owner, p.status = 'published' AS live
           FROM library_posts p WHERE p.id = $1`,
  image: `SELECT p.caption AS text, p.id AS post, NULL::uuid AS comment, p.author_id AS owner, p.status = 'published' AS live FROM image_posts p WHERE p.id = $1`,
  comment: `SELECT c.body AS text, p.id AS post, c.id AS comment, p.author_id AS owner, c.status = 'visible' AND p.status = 'published' AS live
              FROM library_comments c JOIN library_posts p ON p.id = c.post_id WHERE c.id = $1`,
  image_comment: `SELECT c.body AS text, p.id AS post, c.id AS comment, p.author_id AS owner, c.status = 'visible' AND p.status = 'published' AS live
                    FROM image_comments c JOIN image_posts p ON p.id = c.post_id WHERE c.id = $1`,
};

/** How often in a day one person is told that the same writer mentions them, and how many people one writer can have told. */
export const TOLD_EACH_PER_DAY = 10;
export const TOLD_PER_DAY = 50;

/** What a notice opens: `where` for its words, and the post, with the comment that says it. */
function mentionNotice(place: ToldPlace, spot: { post: string | null; comment: string | null }, by: { id: string; username: string; display_name: string | null }): Notification {
  const where = spot.comment ? 'comment' : spot.post ? 'post' : 'bio';
  const name = by.display_name?.trim() || by.username;
  const data = {
    kind: 'mention',
    where,
    fromUserId: by.id,
    fromName: name,
    ...(spot.post ? { postId: spot.post, postType: place === 'image' || place === 'image_comment' ? 'image' : 'library' } : {}),
    ...(spot.comment ? { commentId: spot.comment } : {}),
  };
  return { category: 'friends', ...noticeText(data), data };
}

interface News {
  pool: pg.Pool;
  push: (userId: string, notification: Notification) => Promise<void>;
  log?: { warn(obj: unknown, msg: string): void };
}

let news: News | null = null;

/** Where notices of mentions go, set once at start (app/community.ts, jobs/worker.ts). */
export function setMentionNews(to: News | null): void {
  news = to;
}

/**
 * Tells the people a place mentions, each once, as soon as they can open it: after it is written, after an edit, and when a
 * picture it waited for is cleared. Never of what they could not open, of somebody they muted, or past the day's counts.
 * A notice that fails is logged and holds nothing up. `text`, where the caller has it, spares a read when it calls nobody.
 */
export async function tellMentioned(place: ToldPlace, id: string, text?: string | null): Promise<void> {
  if (!news || (text !== undefined && !text?.includes('@'))) return;
  const { pool, push, log } = news;
  const column = COLUMN[place];
  try {
    const found = await pool.query<{ text: string | null; post: string | null; comment: string | null; owner: string; live: boolean }>(
      `SELECT spot.* FROM (${SPOT[place]}) spot
        WHERE EXISTS (SELECT 1 FROM mentions m WHERE m.${column} = $1 AND m.told_at IS NULL AND m.gone_at IS NULL)`,
      [id],
    );
    const spot = found.rows[0];
    if (!spot?.live) return;
    const names = mentionNames(spot.text ?? '');
    const opens =
      place === 'bio'
        ? `EXISTS (SELECT 1 FROM users b WHERE b.id = m.by_id AND b.id = $3::uuid
                    AND (NOT ${asksFirstSql('b')} OR ${followsSql('u.id', 'b.id')})
                    AND (b.profile_visibility IN ('everyone', 'members') OR (b.profile_visibility = 'friends' AND ${areFriendsSql('b.id', 'u.id')})))`
        : `${writtenForSql('$3::uuid', 'u.id')} AND ${notBlockedSql('$3::uuid', 'u.id')} AND ${commentedForSql('m.by_id', 'u.id')}${
            place === 'post' || place === 'comment' ? ` AND EXISTS (SELECT 1 FROM library_posts lp WHERE lp.id = $4::uuid AND ${postOpenSql('lp', 'u.id')})` : ''
          }`;
    const today = `SELECT count(*) FROM mentions d WHERE d.by_id = m.by_id AND d.told_at > now() - interval '1 day'`;
    const told = await pool.query<{ user_id: string; id: string; username: string; display_name: string | null }>(
      `WITH told AS (
         UPDATE mentions m SET told_at = now()
           FROM users u
          WHERE m.${column} = $1 AND m.told_at IS NULL AND m.gone_at IS NULL AND m.name = ANY($2::text[])
            AND u.id = m.user_id AND ${mentionableSql('m.by_id')} AND ${opens} AND NOT ${switchedOffSql('u.id', 'posts')}
            AND NOT EXISTS (SELECT 1 FROM muted_users q WHERE q.user_id = u.id AND q.muted_id = m.by_id)
            AND (${today} AND d.user_id = m.user_id) < ${TOLD_EACH_PER_DAY} AND (${today}) < ${TOLD_PER_DAY}
         RETURNING m.user_id, m.by_id
       )
       SELECT told.user_id, w.id, w.username, w.display_name FROM told JOIN users w ON w.id = told.by_id`,
      [id, names, spot.owner, ...(place === 'post' || place === 'comment' ? [spot.post] : [])],
    );
    for (const { user_id: to, ...by } of told.rows) await push(to, mentionNotice(place, spot, by));
  } catch (err) {
    log?.warn({ err, place, id }, 'mentioned people not told');
  }
}

/** Tells of a place once the transaction `db` belongs to has committed, for a post that goes up when its picture is cleared. */
export function tellMentionedAfter(db: Executor, place: ToldPlace, ids: readonly string[]): void {
  for (const id of ids) afterCommit(db, () => tellMentioned(place, id));
}
