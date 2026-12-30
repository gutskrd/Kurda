/**
 * News of people: somebody follows you or follows you back, asks to or lets you in, a friend shares a post or a day, somebody comments on your
 * post, answers your comment or reacts. Each is told once it can really be opened, only to somebody who may see it, never
 * past a block or from somebody they muted, and never as often as it happens (the limits below): it is a tap on the
 * shoulder, not a feed.
 *
 * A minor, or somebody whose age is not on record, never learns that they are followed (friends/service.ts), and hears of
 * friends' posts and of reactions only once they turn that on (notifications/prefs.ts). Words are sent only from a friend,
 * and never to a minor's lock screen (push/texts.ts).
 *
 * Comments, answers and reactions stand in the notification list too, without their words, and so does being let in.
 * Followers and whoever asks to be one have lists of their own and friends' posts are on Home, so those are only pushed.
 */
import type { Redis } from 'ioredis';
import type pg from 'pg';
import { pushExcerpt } from '../chat/message-push.js';
import { friendIdsSql } from '../feed/wallSql.js';
import { LESS_REST_DAYS, notQuietedSql } from '../feed/quiet.js';
import { notBlockedSql } from '../friends/blocked.js';
import { followerSeen, followRequests } from '../friends/follow-lists.js';
import { makePushSendJob } from '../jobs/push-jobs.js';
import type { JobQueue } from '../jobs/queue.js';
import { postOpenSql } from '../library/readable.js';
import { postVoicesSql } from '../media/postMedia.js';
import { availableSql } from '../moderation/availability.js';
import { afterCommit, type Executor } from '../moderation/tx.js';
import type { InboxService } from '../notifications/inbox-service.js';
import type { Notification, PushService } from '../push/service.js';
import { noticeText } from '../push/texts.js';
import { namedToSql, openToSql, reactedJoinSql } from '../roj/access.js';
import { areFriendsSql, commentedForSql, followsSql, writtenForSql } from '../users/age.js';
import type { TargetType } from './engagement-service.js';
import { markSql, namedReactorSql } from './post-reactions.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** The same person following again, or becoming a friend again, is news once a month. */
export const FOLLOW_AGAIN_MS = 30 * DAY;
/** New followers one person is told of in a day; the list has them all. */
export const FOLLOWERS_TOLD_PER_DAY = 10;
/** A friend's posts and days tell their friends once in this long. */
export const SHARED_AGAIN_MS = 20 * HOUR;
/** A post that goes up later than this after it was written is no longer news. */
const SHARED_IS_NEWS = '2 days';
/** How many friends one post or day tells. */
const FRIENDS_TOLD = 500;
/** Comments under one post, and answers under it, that one person is told of in a day. */
export const COMMENTS_TOLD_PER_DAY = 10;
/** One post or day tells of a reaction once in this long, and one person's reactions tell the same person twice a day. */
export const REACTED_AGAIN_MS = 6 * HOUR;
export const REACTIONS_TOLD_EACH_PER_DAY = 2;

/** Remembers what was told, so that the limits hold on every server. */
export interface ToldStore {
  /** true the first time `key` is asked for within `ms` */
  first(key: string, ms: number): Promise<boolean>;
  /** counts `key` today, and says whether it is still within `most` */
  within(key: string, most: number): Promise<boolean>;
}

export function redisTold(redis: Pick<Redis, 'set' | 'multi'>): ToldStore {
  return {
    first: async (key, ms) => (await redis.set(`news:${key}`, '1', 'PX', ms, 'NX')) === 'OK',
    within: async (key, most) => {
      const today = `news:${key}:${new Date().toISOString().slice(0, 10)}`;
      const res = await redis.multi().incr(today).pexpire(today, 2 * DAY).exec();
      return Number(res?.[0]?.[1] ?? Infinity) <= most;
    },
  };
}

/** The same in this process alone, for a server without Redis. */
export function memoryTold(now: () => number = Date.now): ToldStore {
  const until = new Map<string, number>();
  const counts = new Map<string, number>();
  return {
    first: async (key, ms) => {
      if ((until.get(key) ?? 0) > now()) return false;
      until.set(key, now() + ms);
      return true;
    },
    within: async (key, most) => {
      const today = `${key}:${new Date(now()).toISOString().slice(0, 10)}`;
      counts.set(today, (counts.get(today) ?? 0) + 1);
      return counts.get(today)! <= most;
    },
  };
}

interface FriendNews {
  pool: pg.Pool;
  told: ToldStore;
  record: (userId: string, notification: Notification) => Promise<void>;
  /** pushes without writing anything into the notification list */
  push: (to: ReadonlyArray<{ userId: string; notification: Notification }>) => Promise<void>;
  log?: { warn(obj: unknown, msg: string): void };
}

let news: FriendNews | null = null;

/** Where the news goes, set once at start (app/community.ts, jobs/worker.ts). */
export function setFriendNews(
  deps: { pool: pg.Pool; inbox: Pick<InboxService, 'record'>; push: PushService; jobs?: JobQueue | null; redis?: Redis | null; log?: FriendNews['log'] } | null,
): void {
  news = deps && {
    pool: deps.pool,
    told: deps.redis ? redisTold(deps.redis) : memoryTold(),
    record: (userId, notification) => deps.inbox.record(userId, notification),
    push: async (to) => {
      if (deps.jobs) return deps.jobs.enqueueMany(makePushSendJob(deps.push), to.map((one) => ({ ...one, recorded: true })));
      await Promise.all(to.map((one) => deps.push.deliver(one.userId, one.notification)));
    },
    log: deps.log,
  };
}

/** Runs one piece of news. It is a courtesy: one that fails is logged and holds nothing up. */
async function tell(what: string, run: (to: FriendNews) => Promise<void>): Promise<void> {
  if (!news) return;
  try {
    await run(news);
  } catch (err) {
    news.log?.warn({ err, what }, 'people’s news not told');
  }
}

interface Named {
  id: string;
  username: string;
  display_name: string | null;
}

const by = (who: Named): { fromUserId: string; fromName: string } => ({ fromUserId: who.id, fromName: who.display_name?.trim() || who.username });

const notice = (category: 'friends' | 'posts', data: Record<string, string>): Notification => ({ category, ...noticeText(data), data });

/** SQL: `reader` keeps `other` quiet: muted, or shown less of for the first days. */
const keptQuietSql = (reader: string, other: string): string => `(EXISTS (SELECT 1 FROM muted_users mq WHERE mq.user_id = ${reader} AND mq.muted_id = ${other})
       OR EXISTS (SELECT 1 FROM less_from lq WHERE lq.user_id = ${reader} AND lq.author_id = ${other} AND lq.created_at > now() - interval '${LESS_REST_DAYS} days'))`;

/** SQL: `reader` has a phone a push can go to. */
const hasPhoneSql = (reader: string): string => `EXISTS (SELECT 1 FROM device_tokens dt WHERE dt.user_id = ${reader})`;

/** `from` began to follow `to`, or followed back and made them friends. */
export function tellFollowed(from: string, to: string): Promise<void> {
  return tell('followed', async ({ pool, told, push }) => {
    const seen = await followerSeen(pool, to, from);
    if (!seen) return;
    if (!(await told.first(`${seen.friends ? 'friends' : 'followed'}:${from}:${to}`, FOLLOW_AGAIN_MS))) return;
    if (!seen.friends && !(await told.within(`followers:${to}`, FOLLOWERS_TOLD_PER_DAY))) return;
    await push([{ userId: to, notification: notice('friends', { kind: seen.friends ? 'friends_now' : 'followed', ...by(seen) }) }]);
  });
}

/** `from` asked to follow `to`, whose account is private. */
export function tellAsked(from: string, to: string): Promise<void> {
  return tell('asked', async ({ pool, told, push }) => {
    const who = (await followRequests(pool, to)).people.find((p) => p.userId === from);
    if (!who || !(await told.first(`asked:${from}:${to}`, FOLLOW_AGAIN_MS)) || !(await told.within(`followers:${to}`, FOLLOWERS_TOLD_PER_DAY))) return;
    await push([{ userId: to, notification: notice('friends', { kind: 'follow_request', fromUserId: from, fromName: who.displayName?.trim() || who.username }) }]);
  });
}

/** `owner` let `asker` in, who hears of it from them alone. */
export function tellLetIn(owner: string, asker: string): Promise<void> {
  return tell('let in', async ({ pool, record, push }) => {
    const r = await pool.query<Named>(
      `SELECT u.id, u.username, u.display_name FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL AND ${availableSql('u')} AND ${followsSql('$2::uuid', 'u.id')}`,
      [owner, asker],
    );
    if (!r.rows[0]) return;
    const notification = notice('friends', { kind: 'let_in', ...by(r.rows[0]) });
    await record(asker, notification);
    await push([{ userId: asker, notification }]);
  });
}

type Shared = 'photo' | 'poll' | 'voice' | 'words' | 'day';

/** What a post says: its title or its words, without the marks its writer set them with. */
const said = (title: string | null, body: string | null): string => pushExcerpt((title?.trim() || body || '').replace(/[*_~#>]+/g, ' '));

/** Tells a friend's friends of what they shared, unless they already heard from them today. */
async function share(to: FriendNews, who: Named, readers: readonly string[], what: Shared, words: string, where: Record<string, string>): Promise<void> {
  if (readers.length === 0 || !(await to.told.first(`shared:${who.id}`, SHARED_AGAIN_MS))) return;
  const notification = notice('posts', { kind: what === 'day' ? 'friend_day' : 'friend_post', what, ...by(who), ...(words ? { words } : {}), ...where });
  await to.push(readers.map((userId) => ({ userId, notification })));
}

/** SQL: the friends `u` of the writer `w` who can be told of something of theirs that `opens` to them. */
const friendsToldSql = (opens: string): string => `ARRAY(SELECT u.id FROM users u
          WHERE u.id IN (${friendIdsSql('w.id')}) AND u.deleted_at IS NULL AND ${availableSql('u')} AND ${hasPhoneSql('u.id')}
            AND NOT ${keptQuietSql('u.id', 'w.id')} AND ${opens}
          LIMIT ${FRIENDS_TOLD})`;

/** A post is up: straight away, or once its pictures or its voice were cleared. */
export function tellPosted(type: TargetType, id: string): Promise<void> {
  return tell('posted', async (to) => {
    const p = type === 'library' ? 'l' : 'i';
    const opens = `${writtenForSql('w.id', 'u.id')} AND ${notBlockedSql('w.id', 'u.id')} AND ${notQuietedSql(p, type, 'u.id')}${type === 'library' ? ` AND ${postOpenSql('l', 'u.id')} AND NOT u.id = ANY(COALESCE(l.made_with, '{}'))` : ''}`;
    const columns =
      type === 'library'
        ? `l.title, l.body, CASE WHEN EXISTS (SELECT 1 FROM post_polls pp WHERE pp.post_id = l.id) THEN 'poll'
                                 WHEN EXISTS (SELECT 1 FROM library_post_media pm WHERE pm.post_id = l.id) THEN 'photo'
                                 WHEN EXISTS (SELECT 1 FROM ${postVoicesSql('l')} s) THEN 'voice' ELSE 'words' END AS what`
        : `NULL AS title, i.caption AS body, 'photo' AS what`;
    const res = await to.pool.query<Named & { title: string | null; body: string | null; what: Shared; readers: string[] }>(
      `SELECT w.id, w.username, w.display_name, ${columns}, ${friendsToldSql(opens)} AS readers
         FROM ${type === 'library' ? 'library_posts l' : 'image_posts i'} JOIN users w ON w.id = ${p}.author_id
        WHERE ${p}.id = $1 AND ${p}.status = 'published' AND ${p}.created_at > now() - interval '${SHARED_IS_NEWS}'
          AND w.deleted_at IS NULL AND ${availableSql('w')}`,
      [id],
    );
    const post = res.rows[0];
    if (post) await share(to, post, post.readers, post.what, said(post.title, post.body), { postId: id, postType: type });
  });
}

/** A picture of somebody's day is up. */
export function tellDay(id: string): Promise<void> {
  return tell('day', async (to) => {
    const res = await to.pool.query<Named & { readers: string[] }>(
      `SELECT w.id, w.username, w.display_name, ${friendsToldSql(openToSql('r', 'u.id'))} AS readers
         FROM roj_items r JOIN users w ON w.id = r.author_id WHERE r.id = $1 AND r.expires_at > now()`,
      [id],
    );
    const day = res.rows[0];
    if (day) await share(to, day, day.readers, 'day', '', {});
  });
}

/** Tells of posts and days once the transaction `db` belongs to has committed: they go up when their pictures are cleared. */
export function tellSharedAfter(db: Executor, type: TargetType | 'roj', ids: readonly string[]): void {
  for (const id of ids) afterCommit(db, () => (type === 'roj' ? tellDay(id) : tellPosted(type, id)));
}

/**
 * A comment is up: whoever wrote the comment it answers hears of an answer, and whoever made the post of a comment, unless the
 * comment named them, which `tellMentioned` has told them already.
 */
export function tellCommented(type: TargetType, id: string): Promise<void> {
  return tell('commented', async (to) => {
    const [comments, posts, names] = type === 'library' ? ['library_comments', 'library_posts', 'comment_id'] : ['image_comments', 'image_posts', 'image_comment_id'];
    const res = await to.pool.query<Named & { body: string | null; post: string; reader: string; answers: boolean; friends: boolean }>(
      `SELECT w.id, w.username, w.display_name, c.body, p.id AS post, u.id AS reader, u.id IS NOT DISTINCT FROM a.author_id AS answers,
              ${areFriendsSql('w.id', 'u.id')} AS friends
         FROM ${comments} c JOIN ${posts} p ON p.id = c.post_id JOIN users w ON w.id = c.author_id
         LEFT JOIN ${comments} a ON a.id = c.parent_comment_id
         JOIN users u ON u.id = ANY(ARRAY[p.author_id, a.author_id]${type === 'library' ? ' || p.made_with' : ''}) AND u.id <> c.author_id
        WHERE c.id = $1 AND c.status = 'visible' AND p.status = 'published' AND w.deleted_at IS NULL AND ${availableSql('w')}
          AND u.deleted_at IS NULL AND ${availableSql('u')} AND ${writtenForSql('p.author_id', 'u.id')} AND ${commentedForSql('w.id', 'u.id')}
          AND ${notBlockedSql('w.id', 'u.id')} AND ${notBlockedSql('p.author_id', 'u.id')} AND NOT ${keptQuietSql('u.id', 'w.id')}
          ${type === 'library' ? `AND ${postOpenSql('p', 'u.id')}` : ''}
          AND NOT EXISTS (SELECT 1 FROM mentions m WHERE m.${names} = c.id AND m.user_id = u.id AND m.told_at IS NOT NULL)`,
      [id],
    );
    for (const { reader, answers, friends, body, post, ...who } of res.rows) {
      if (!(await to.told.within(`${answers ? 'answers' : 'comments'}:${post}:${reader}`, COMMENTS_TOLD_PER_DAY))) continue;
      const notification = notice('friends', { kind: answers ? 'answered' : 'commented', ...by(who), postId: post, postType: type, commentId: id });
      await to.record(reader, notification);
      // A recording or a sticker comes without words.
      const words = friends && body ? pushExcerpt(body) : '';
      await to.push([{ userId: reader, notification: words ? { ...notification, data: { ...notification.data, words } } : notification }]);
    }
  });
}

/** `from` reacted to a post or a day; its owner hears of it if they are told who reacted at all. */
export function tellReacted(type: TargetType | 'roj', id: string, from: string): Promise<void> {
  return tell('reacted', async (to) => {
    const res =
      type === 'roj'
        ? await to.pool.query<Named & { owner: string; emoji: string }>(
            `SELECT w.id, w.username, w.display_name, r.author_id AS owner, shown.reaction AS emoji
               FROM roj_seen s JOIN roj_items r ON r.id = s.roj_id JOIN users w ON w.id = s.viewer_id ${reactedJoinSql('s', 'shown')}
              WHERE s.roj_id = $1 AND s.viewer_id = $2 AND shown.reaction IS NOT NULL AND r.status = 'published'
                AND ${namedToSql('w', 'r.author_id')} AND NOT ${keptQuietSql('r.author_id', 'w.id')}`,
            [id, from],
          )
        : await to.pool.query<Named & { owner: string; emoji: string }>(
            `SELECT w.id, w.username, w.display_name, p.author_id AS owner, shown.reaction AS emoji
               FROM (SELECT user_id, target_type, target_id, face_id, ${markSql('g')} AS reaction FROM post_engagements g
                      WHERE user_id = $2 AND target_type = $3 AND target_id = $1 AND kind = 'like') e
               JOIN ${type === 'library' ? 'library_posts' : 'image_posts'} p ON p.id = e.target_id JOIN users w ON w.id = e.user_id ${reactedJoinSql('e', 'shown')}
              WHERE p.status = 'published' AND shown.reaction IS NOT NULL AND ${namedReactorSql('e', 'w', 'p.author_id')} AND NOT ${keptQuietSql('p.author_id', 'w.id')}`,
            [id, from, type],
          );
    const row = res.rows[0];
    if (!row) return;
    const { owner, emoji, ...who } = row;
    if (!(await to.told.first(`reacted:${id}`, REACTED_AGAIN_MS)) || !(await to.told.within(`reactions:${from}:${owner}`, REACTIONS_TOLD_EACH_PER_DAY))) return;
    const at: Record<string, string> = type === 'roj' ? { where: 'day', rojId: id } : { where: 'post', postId: id, postType: type };
    const notification = notice('posts', { kind: 'reacted', emoji, ...by(who), ...at });
    await to.record(owner, notification);
    await to.push([{ userId: owner, notification }]);
  });
}
