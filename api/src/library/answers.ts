/**
 * What a written post carries for each reader beyond its words and pictures: its poll as they may see it, who may
 * answer it and whether they may, the post it quotes, and its writer's voice or its makers'. The post's own page and the wall both attach these here, in
 * one query for a page of posts and one more each only when some of them carry a poll or a quote.
 */
import type pg from 'pg';
import {
  mayAnswer,
  quoteExcerpt,
  type PostPollView,
  type PostQuoteView,
  type QuotedAuthor,
  type MakerVoice,
  type PostVoice,
  type ReplyRule,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { askOften } from '../db/often.js';
import { pictureStateSql, postVoicesSql } from '../media/postMedia.js';
import { smallUrl } from '../media/storage.js';
import { loadAuthors, unknownAuthor } from '../social/authors.js';
import { areFriendsSql, writtenForSql } from '../users/age.js';
import { linkedPostOpenSql } from './readable.js';
import { notBlockedSql } from '../friends/blocked.js';

type Executor = Pick<pg.Pool, 'query'>;

export interface PostAnswers {
  replyRule: ReplyRule;
  /** this reader may reply and quote; for someone signed out, whether signing in would be enough */
  canReply: boolean;
  /** present while this reader and its writer are friends, so the reader may write to them about it */
  mayWrite?: true;
  poll: PostPollView | null;
  quoted: PostQuoteView | null;
  /** its writer's voice: null where it has none, or, to anyone but them, while it waits for a person */
  voice: PostVoice | null;
  /** what each of several who made it says, whoever started it first; absent where nobody does */
  voices?: MakerVoice[];
}

/** What a post without these carries: an older picture post, or one this reader is not sent. */
export const OPEN_ANSWERS: PostAnswers = { replyRule: 'anyone', canReply: true, poll: null, quoted: null, voice: null };

/** Whether `viewer` may reply to or quote a post (a uuid placeholder or column), as SQL over its row `alias`. */
export function mayAnswerSql(alias: string, viewer: string): string {
  return `(${alias}.author_id = ${viewer} OR ${alias}.reply_rule = 'anyone'
           OR (${alias}.reply_rule = 'friends' AND ${areFriendsSql(`${alias}.author_id`, viewer)}))`;
}

export interface AnswerRuleRow {
  id: string;
  author_id: string;
  reply_rule: ReplyRule;
  quote_of: string | null;
  friend: boolean;
  has_poll: boolean;
  voice: SaidRow | null;
  voices: (SaidRow & { by: string })[] | null;
}
/** A recording as its upload has it. */
interface SaidRow {
  key: string;
  ms: number | null;
  bars: string | null;
  state: 'clear' | 'held' | 'removed';
}

/** The columns `answersFrom` reads off a written post row `l`, for a caller that reads that row for more besides. */
export function answerRuleColumnsSql(viewer: string): string {
  return `l.id, l.author_id, l.reply_rule, l.quote_of, ${areFriendsSql('l.author_id', viewer)} AS friend,
          EXISTS (SELECT 1 FROM post_polls p WHERE p.post_id = l.id) AS has_poll,
          (SELECT jsonb_build_object('key', v.key, 'ms', v.sound_ms, 'bars', v.sound_bars, 'state', ${pictureStateSql('v')})
             FROM media_uploads v WHERE v.key = l.audio_media_id) AS voice,
          CASE WHEN l.made_with IS NOT NULL THEN
            (SELECT jsonb_agg(jsonb_build_object('by', jp.user_id, 'key', v.key, 'ms', v.sound_ms, 'bars', v.sound_bars, 'state', ${pictureStateSql('v')})
                              ORDER BY jp.user_id = l.author_id DESC, array_position(l.made_with, jp.user_id))
               FROM joint_boards jb JOIN joint_people jp ON jp.board_id = jb.id JOIN media_uploads v ON v.key = jp.voice_key WHERE jb.post_id = l.id) END AS voices`;
}

/** These posts' answers for one reader, by post id; ids that are not written posts are left out. */
export async function answersFor(
  db: Executor,
  postIds: readonly string[],
  viewerId: string | null,
  publicUrl: PublicUrl,
  now: Date = new Date(),
): Promise<Map<string, PostAnswers>> {
  if (postIds.length === 0) return new Map();
  const rules = await db.query<AnswerRuleRow>(
    `SELECT ${answerRuleColumnsSql('$2::uuid')} FROM library_posts l WHERE l.id = ANY($1::uuid[])`,
    [postIds, viewerId],
  );
  return answersFrom(db, rules.rows, viewerId, publicUrl, now);
}

/** The answers for rule rows already read, by post id, with the polls and quotes some of them carry. */
export async function answersFrom(
  db: Executor,
  rows: readonly AnswerRuleRow[],
  viewerId: string | null,
  publicUrl: PublicUrl,
  now: Date = new Date(),
): Promise<Map<string, PostAnswers>> {
  const out = new Map<string, PostAnswers>();
  const withPoll = rows.filter((r) => r.has_poll);
  const quotedIds = [...new Set(rows.flatMap((r) => (r.quote_of ? [r.quote_of] : [])))];
  const [polls, quotes] = await Promise.all([
    pollsFor(db, withPoll.map((r) => r.id), viewerId, now),
    quotesFor(db, quotedIds, viewerId, publicUrl),
  ]);
  for (const r of rows) {
    const voices = (r.voices ?? []).flatMap((v): MakerVoice[] => {
      const said = voiceOf(v, viewerId === v.by, publicUrl);
      return said ? [{ by: v.by, ...said }] : [];
    });
    out.set(r.id, {
      replyRule: r.reply_rule,
      canReply: mayAnswer(r.reply_rule, { isAuthor: viewerId === r.author_id, isFriend: r.friend }),
      ...(r.friend ? { mayWrite: true as const } : {}),
      poll: polls.get(r.id) ?? null,
      quoted: r.quote_of ? (quotes.get(r.quote_of) ?? { gone: true, id: r.quote_of }) : null,
      voice: voiceOf(r.voice, viewerId === r.author_id, publicUrl),
      ...(voices.length > 0 ? { voices } : {}),
    });
  }
  return out;
}

/** A recording as this reader gets it: its writer sees that it waits, others nothing until it does not. */
function voiceOf(voice: AnswerRuleRow['voice'], own: boolean, publicUrl: PublicUrl): PostVoice | null {
  if (!voice || voice.state === 'removed' || (voice.state === 'held' && !own)) return null;
  return { url: voice.state === 'clear' ? publicUrl(voice.key) : null, ms: voice.ms ?? 0, bars: voice.bars ?? '' };
}

interface PollRow {
  post_id: string;
  choices: string[];
  ends_at: Date;
  counts: number[];
  mine: number | null;
}

/** Each poll with its counts per choice and this reader's vote, read from the votes in one statement. */
export async function pollsFor(
  db: Executor,
  postIds: readonly string[],
  viewerId: string | null,
  now: Date = new Date(),
): Promise<Map<string, PostPollView>> {
  const out = new Map<string, PostPollView>();
  if (postIds.length === 0) return out;
  const res = await db.query<PollRow>(
    `SELECT p.post_id, p.choices, p.ends_at,
            ARRAY(SELECT (SELECT count(*) FROM post_poll_votes v WHERE v.post_id = p.post_id AND v.choice = g.c)::int
                    FROM generate_series(0, cardinality(p.choices) - 1) AS g(c) ORDER BY g.c) AS counts,
            (SELECT v.choice FROM post_poll_votes v WHERE v.post_id = p.post_id AND v.user_id = $2::uuid) AS mine
       FROM post_polls p WHERE p.post_id = ANY($1::uuid[])`,
    [postIds, viewerId],
  );
  for (const r of res.rows) out.set(r.post_id, pollView(r, now));
  return out;
}

/** One poll as one reader is sent it, its author included: counts once they voted or once it closed. */
export function pollView(r: Pick<PollRow, 'choices' | 'ends_at' | 'counts' | 'mine'>, now: Date): PostPollView {
  const ended = r.ends_at.getTime() <= now.getTime();
  const shown = ended || r.mine !== null;
  return {
    choices: r.choices.map((text, i) => ({ text, votes: shown ? (r.counts[i] ?? 0) : null })),
    voters: r.counts.reduce((a, b) => a + b, 0),
    endsAt: r.ends_at.toISOString(),
    ended,
    mine: r.mine,
    canVote: !ended && r.mine === null,
  };
}

interface QuoteRow {
  id: string;
  author_id: string;
  made_with: string[] | null;
  type: 'gotin' | 'story' | 'poem';
  title: string | null;
  body: string;
  at: Date;
  shown: boolean;
  has_poll: boolean;
  voice_ms: number | null;
}

/**
 * The quoted posts as small cards for one reader. One taken down, or one this reader may not see, is `gone`, as is
 * one deleted meanwhile (left out here, so the caller fills it in).
 */
export async function quotesFor(db: Executor, ids: readonly string[], viewerId: string | null, publicUrl: PublicUrl): Promise<Map<string, PostQuoteView>> {
  const out = new Map<string, PostQuoteView>();
  if (ids.length === 0) return out;
  const res = await askOften<QuoteRow>(
    db,
    `SELECT q.id, q.author_id, q.made_with, q.type, q.title, q.body, COALESCE(q.published_at, q.created_at) AS at,
            (q.status = 'published' AND ${writtenForSql('q.author_id', '$2::uuid')} AND ${linkedPostOpenSql('q', '$2::uuid')}
             AND ${notBlockedSql('q.author_id', '$2::uuid')}) AS shown,
            EXISTS (SELECT 1 FROM post_polls p WHERE p.post_id = q.id) AS has_poll,
            (SELECT sum(COALESCE(v.sound_ms, 0))::int FROM ${postVoicesSql('q')} s JOIN media_uploads v ON v.key = s.key WHERE ${pictureStateSql('v')} = 'clear') AS voice_ms
       FROM library_posts q WHERE q.id = ANY($1::uuid[])`,
    [ids, viewerId],
  );
  const shown = res.rows.filter((r) => r.shown);
  const [authors, pictures] = await Promise.all([
    loadAuthors(db as pg.Pool, shown.flatMap((r) => [r.author_id, ...(r.made_with ?? [])]), publicUrl),
    shown.length > 0
      ? db.query<{ post_id: string; media_key: string; alt_text: string | null; width: number | null; height: number | null; small: boolean }>(
          `SELECT pm.post_id, pm.media_key, pm.alt_text, pm.width, pm.height, COALESCE(m.small_bytes, 0) > 0 AS small
             FROM library_post_media pm LEFT JOIN media_uploads m ON m.key = pm.media_key
            WHERE pm.post_id = ANY($1::uuid[]) AND ${pictureStateSql('m')} = 'clear'
            ORDER BY pm.post_id, pm.position`,
          [shown.map((r) => r.id)],
        )
      : Promise.resolve({ rows: [] }),
  ]);
  const byPost = new Map<string, typeof pictures.rows>();
  for (const p of pictures.rows) byPost.set(p.post_id, [...(byPost.get(p.post_id) ?? []), p]);
  const named = (id: string): QuotedAuthor => {
    const { username, displayName, avatarUrl, unavailable, member } = authors.get(id) ?? unknownAuthor(id);
    return { id, username, displayName, avatarUrl, ...(unavailable ? { unavailable: true as const } : {}), ...(member ? { member: true as const } : {}) };
  };
  for (const r of res.rows) {
    if (!r.shown) {
      out.set(r.id, { gone: true, id: r.id });
      continue;
    }
    const list = byPost.get(r.id) ?? [];
    const first = list.find((p) => publicUrl(p.media_key) !== null);
    out.set(r.id, {
      gone: false,
      id: r.id,
      author: named(r.author_id),
      ...(r.made_with ? { makers: r.made_with.map(named) } : {}),
      kind: r.type,
      title: r.title,
      excerpt: quoteExcerpt(r.body),
      // the card shows it small, so its small copy is the one sent
      image: first ? { url: (first.small ? smallUrl(first.media_key, publicUrl) : null) ?? publicUrl(first.media_key)!, alt: first.alt_text, width: first.width, height: first.height } : null,
      pictures: list.length,
      poll: r.has_poll,
      voice: r.voice_ms === null ? null : { ms: r.voice_ms },
      at: r.at.toISOString(),
    });
  }
  return out;
}

/** Why someone may not quote a post: it is not there for them, or its author keeps answers to fewer people. */
export type QuoteProblem = { code: 'QUOTE_NOT_FOUND' } | { code: 'QUOTE_NOT_ALLOWED' };

/** Whether `authorId` may quote post `quoteOf` now, or why not. */
export async function quoteProblem(db: Executor, quoteOf: string, authorId: string): Promise<QuoteProblem | null> {
  const res = await db.query<{ allowed: boolean }>(
    `SELECT ${mayAnswerSql('q', '$2::uuid')} AS allowed FROM library_posts q
      WHERE q.id = $1 AND q.status = 'published' AND ${writtenForSql('q.author_id', '$2::uuid')} AND ${linkedPostOpenSql('q', '$2::uuid')}
        AND ${notBlockedSql('q.author_id', '$2::uuid')}`,
    [quoteOf, authorId],
  );
  if (res.rowCount === 0) return { code: 'QUOTE_NOT_FOUND' };
  return res.rows[0]!.allowed ? null : { code: 'QUOTE_NOT_ALLOWED' };
}

/** Why a vote is refused: no such poll for this reader, it has closed, or they already voted. */
export type VoteRefusal = 'not-found' | 'ended' | 'voted' | 'choice';

/** Casts one reader's vote, once; the poll as they now see it, or why not. */
export async function castVote(
  db: Executor,
  postId: string,
  userId: string,
  choice: number,
  now: Date = new Date(),
): Promise<{ ok: true; poll: PostPollView } | { ok: false; reason: VoteRefusal }> {
  const found = await db.query<{ choices: string[]; ends_at: Date }>(
    `SELECT p.choices, p.ends_at FROM post_polls p JOIN library_posts l ON l.id = p.post_id
      WHERE p.post_id = $1 AND l.status = 'published' AND ${writtenForSql('l.author_id', '$2::uuid')} AND ${linkedPostOpenSql('l', '$2::uuid')}
        AND ${notBlockedSql('l.author_id', '$2::uuid')}`,
    [postId, userId],
  );
  const poll = found.rows[0];
  if (!poll) return { ok: false, reason: 'not-found' };
  if (poll.ends_at.getTime() <= now.getTime()) return { ok: false, reason: 'ended' };
  if (!Number.isInteger(choice) || choice < 0 || choice >= poll.choices.length) return { ok: false, reason: 'choice' };
  // The poll's closing time is checked again as the vote goes in, so one sent as it closes is not counted after.
  const cast = await db.query(
    `INSERT INTO post_poll_votes (post_id, user_id, choice)
     SELECT $1, $2, $3 FROM post_polls WHERE post_id = $1 AND ends_at > now()
     ON CONFLICT (post_id, user_id) DO NOTHING`,
    [postId, userId, choice],
  );
  if (cast.rowCount === 0) {
    const mine = await db.query(`SELECT 1 FROM post_poll_votes WHERE post_id = $1 AND user_id = $2`, [postId, userId]);
    return { ok: false, reason: mine.rowCount ? 'voted' : 'ended' };
  }
  const views = await pollsFor(db, [postId], userId, now);
  return { ok: true, poll: views.get(postId)! };
}

/** Writes a new post's poll, open for its days from now. */
export async function writePoll(db: Executor, postId: string, poll: { choices: string[]; days: number }): Promise<void> {
  await db.query(
    `INSERT INTO post_polls (post_id, choices, ends_at) VALUES ($1, $2::text[], now() + make_interval(days => $3::int))`,
    [postId, poll.choices, poll.days],
  );
}
