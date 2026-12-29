/**
 * Posts several people make at once (shared joint.ts). A board is open to two to five friends, who lay lines, notes,
 * stickers and photos on its pages at the same time and see each other do it (joint/live.ts), and each may say something in
 * one recording; then whoever started it posts it, and it stands on everybody's profile.
 *
 * Everyone changes only their own things, so no two changes can be at odds: the server keeps each batch in the order it
 * comes, under the board's lock and its next number, and a phone that was away asks for what came after its own.
 *
 * Who may be on one: friends of whoever asks them, each the friend of everybody else on it or, like them, a known adult,
 * and never two with a block between them. The post goes up only once everybody with something on it has said they are
 * done, through the checks every post goes through, and is read by whoever each of them lets read what they write
 * (library/readable.ts). Any of them can take their part out of it at any time, without asking.
 */
import type pg from 'pg';
import {
  JOINT_BATCH_MAX,
  JOINT_OPEN_MAX,
  JOINT_PAGES_MAX,
  JOINT_PEOPLE_MAX,
  JOINT_QUIET_DAYS,
  DEFAULT_PAPER,
  NO_LOAD,
  checkJointWhat,
  checkLetterDecor,
  isJointId,
  jointFull,
  jointRoom,
  loadWith,
  pointsOf,
  type JointCard,
  type JointChange,
  type JointChanged,
  type JointFriend,
  type JointKind,
  type JointLoad,
  type JointMisfit,
  type JointPage,
  type JointPerson,
  type JointRefusal,
  type JointSpoken,
  type JointView,
  type JointWhat,
  type LetterPaper,
  type ReplyRule,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { resolveAvatarUrl } from '../cosmetics/access.js';
import { notBlockedSql } from '../friends/blocked.js';
import { postWords, type LibraryService, type PostRejection } from '../library/service.js';
import type { MediaStorage } from '../media/storage.js';
import { claimPostPictures, releasePostPictures } from '../media/postMedia.js';
import { availableSql } from '../moderation/availability.js';
import { voiceAttachable } from '../moderation/restrictions.js';
import type { ModerationService } from '../moderation/service.js';
import type { PictureReviewService } from '../moderation/pictures-service.js';
import { inTransaction, type Executor } from '../moderation/tx.js';
import type { ProgressNotices } from '../notifications/progress-notices.js';
import { parentalAllows, switchedOffSql } from '../parental/supervision.js';
import { AppError } from '../plugins/errors.js';
import { noticeText } from '../push/texts.js';
import type { RealtimeGateway } from '../realtime/gateway.js';
import { finishPictures, letGoOfPictures, lockPictures } from '../roj/pictures.js';
import type { PostGate } from '../trust/post-gate.js';
import { areFriendsSql, closedHereSql, notKnownAdultSql } from '../users/age.js';
import {
  boundOf,
  dropBoards,
  lockBoard,
  makersOf,
  pagesOf,
  peopleOf,
  saidOn,
  takeOut,
  tellPeople,
  thingSent,
  thingsOf,
  type BoardRow,
  type ThingRow,
} from './boards.js';
import { partFromBoardAfter, tellBoardAfter } from './news.js';
import { assertOwnStickers } from '../stickers/access.js';

/** Things ever laid on one board, taken away ones too: far past what its pages hold, so only a machine meets it. */
const LAID_MAX = 20_000;
/** How long somebody who opened a board may join its room; opening it again starts it anew. */
const ROOM_SECONDS = 6 * 3600;

export interface JointDeps {
  library: LibraryService;
  gate: PostGate;
  publicUrl: PublicUrl;
  storage: () => MediaStorage | null;
  realtime: Pick<RealtimeGateway, 'invite'>;
  pictures?: Pick<PictureReviewService, 'ownerLinks' | 'holdVoice'>;
  moderation?: Pick<ModerationService, 'filter'>;
  notices?: Pick<ProgressNotices, 'push'>;
  log?: { warn(obj: unknown, msg: string): void };
}

const notFound = (): AppError => new AppError('JOINT_NOT_FOUND', 404, 'no such board here');
const notStarter = (): AppError => new AppError('JOINT_NOT_YOURS', 403, 'only whoever started it can do that');
const cantAsk = (reason: JointMisfit): AppError => new AppError('JOINT_CANT_ASK', 403, 'this person cannot be asked onto this board', { reason });
const full = (): AppError => new AppError('JOINT_FULL', 409, `a board holds ${JOINT_PEOPLE_MAX} people at most`, { max: JOINT_PEOPLE_MAX });
const notReady = (waiting: readonly string[]): AppError => new AppError('JOINT_NOT_READY', 409, 'not everybody is done yet', { waiting });
const changed = (seq: number): AppError => new AppError('JOINT_CHANGED', 409, 'something on it has changed since', { seq });

/** SQL: the people behind `a` and `b` (users aliases) may be on one board: friends, or both known adults, without a block. */
const mayMeetSql = (a: string, b: string): string =>
  `(${notBlockedSql(`${a}.id`, `${b}.id`)} AND (${areFriendsSql(`${a}.id`, `${b}.id`)} OR NOT (${notKnownAdultSql(a)} OR ${notKnownAdultSql(b)})))`;

/** SQL: whoever is behind `u` can be on a board at all. */
const canJoinSql = (u: string): string => `(${u}.deleted_at IS NULL AND NOT ${u}.guest AND ${u}.kind <> 'child' AND ${availableSql(u)} AND NOT ${closedHereSql(u, 'posts')})`;

/** SQL: the open boards somebody is on or asked to. */
const openCountSql = (user: string, except: string): string =>
  `(SELECT count(*)::int FROM joint_people p JOIN joint_boards b ON b.id = p.board_id WHERE p.user_id = ${user} AND b.status = 'open' AND b.id IS DISTINCT FROM ${except}::uuid)`;

export class JointService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: JointDeps,
  ) {}

  /** The open boards this person is on or asked to, the last touched first. */
  async mine(userId: string): Promise<{ boards: JointCard[]; canStart: boolean }> {
    const r = await this.pool.query<{ id: string; starter_id: string; updated_at: Date; pages: number }>(
      `SELECT b.id, b.starter_id, b.updated_at, (SELECT count(*)::int FROM joint_pages g WHERE g.board_id = b.id) AS pages
         FROM joint_people p JOIN joint_boards b ON b.id = p.board_id
        WHERE p.user_id = $1 AND b.status = 'open' ORDER BY b.updated_at DESC, b.id`,
      [userId],
    );
    const people = await peopleOf(this.pool, r.rows.map((b) => b.id), this.deps.publicUrl);
    const boards = r.rows.map((b): JointCard => {
      const on = people.get(b.id) ?? [];
      return { id: b.id, starter: b.starter_id, people: on, asked: on.some((p) => p.id === userId && p.asked), pages: b.pages, updatedAt: b.updated_at.toISOString() };
    });
    return { boards, canStart: boards.length < JOINT_OPEN_MAX };
  }

  /** This person's friends, each with why they cannot be asked onto `boardId`, or onto a new board. */
  async friends(userId: string, boardId: string | null): Promise<{ people: JointFriend[] }> {
    if (boardId) await this.hereOr404(this.pool, boardId, userId);
    const r = await this.pool.query<{
      id: string; username: string; display_name: string | null; profile_photo_key: string | null; selected_avatar_key: string | null; off: boolean; fits: boolean; open: number;
    }>(
      `SELECT u.id, u.username::text AS username, u.display_name, u.profile_photo_key, u.selected_avatar_key,
              ${switchedOffSql('u.id', 'posts')} AS off,
              NOT EXISTS (SELECT 1 FROM joint_people p JOIN users o ON o.id = p.user_id WHERE p.board_id = $2::uuid AND o.id <> u.id AND NOT ${mayMeetSql('u', 'o')}) AS fits,
              ${openCountSql('u.id', '$2')} AS open
         FROM friendships f JOIN users u ON u.id = CASE WHEN f.user_lo = $1 THEN f.user_hi ELSE f.user_lo END
        WHERE f.status = 'accepted' AND (f.user_lo = $1 OR f.user_hi = $1) AND ${canJoinSql('u')} AND ${notBlockedSql('$1::uuid', 'u.id')}
          AND NOT EXISTS (SELECT 1 FROM joint_people p WHERE p.board_id = $2::uuid AND p.user_id = u.id)
        ORDER BY lower(COALESCE(u.display_name, u.username::text)) LIMIT 500`,
      [userId, boardId],
    );
    return {
      people: r.rows.map((u) => {
        const no = u.off ? 'switch' : !u.fits ? 'not_with_everyone' : u.open >= JOINT_OPEN_MAX ? 'full' : null;
        const avatarUrl = resolveAvatarUrl(u.profile_photo_key, u.selected_avatar_key, this.deps.publicUrl);
        return { id: u.id, username: u.username, displayName: u.display_name, avatarUrl, ...(no ? { no } : {}) };
      }),
    };
  }

  /** Starts a board with one empty page on `paper` and asks these friends onto it. 409 JOINT_TOO_MANY, and what asking refuses. */
  async start(userId: string, friendIds: readonly string[], paper: unknown): Promise<JointView> {
    const asked = [...new Set(friendIds)].filter((id) => id !== userId);
    const sheet = paperOf(paper ?? DEFAULT_PAPER);
    const id = await inTransaction(this.pool, async (client) => {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('joint:' || $1::text))`, [userId]);
      const open = await client.query<{ n: number }>(`SELECT ${openCountSql('$1::uuid', 'NULL')} AS n`, [userId]);
      if (open.rows[0]!.n >= JOINT_OPEN_MAX) throw new AppError('JOINT_TOO_MANY', 409, `you can be on ${JOINT_OPEN_MAX} open boards at once`, { max: JOINT_OPEN_MAX });
      const made = await client.query<{ id: string }>(`INSERT INTO joint_boards (starter_id, paper) VALUES ($1, $2::jsonb) RETURNING id`, [userId, JSON.stringify(sheet)]);
      const boardId = made.rows[0]!.id;
      await client.query(`INSERT INTO joint_people (board_id, user_id, joined_at) VALUES ($1, $2, now())`, [boardId, userId]);
      await client.query(`INSERT INTO joint_pages (board_id, id, added_by, place) VALUES ($1, gen_random_uuid(), $2, 0)`, [boardId, userId]);
      for (const friend of asked) await this.addAsked(client, boardId, userId, friend);
      return boardId;
    });
    await this.tellAsked(userId, id, asked);
    return this.open(userId, id);
  }

  /** Asks one more friend. 404 JOINT_NOT_FOUND, 409 JOINT_FULL, JOINT_ALREADY_IN or JOINT_THEY_HAVE_MANY, 403 JOINT_CANT_ASK. */
  async ask(userId: string, boardId: string, friendId: string): Promise<{ people: JointPerson[] }> {
    const people = await inTransaction(this.pool, async (client) => {
      await this.locked(client, boardId, userId);
      await this.addAsked(client, boardId, userId, friendId);
      await tellPeople(client, boardId, this.deps.publicUrl);
      return this.people(client, boardId);
    });
    await this.tellAsked(userId, boardId, [friendId]);
    return { people };
  }

  /** Joins a board one was asked onto, as long as one still fits with everybody there. 404 JOINT_NOT_FOUND, 403 JOINT_CANT_ASK. */
  async join(userId: string, boardId: string): Promise<JointView> {
    const asker = await inTransaction(this.pool, async (client) => {
      const board = await lockBoard(client, boardId);
      if (!board || board.status !== 'open') throw notFound();
      if (!(await this.fits(client, boardId, userId))) throw cantAsk('not_with_everyone');
      const waits = await this.askerOf(client, board, userId);
      const joined = await client.query(`UPDATE joint_people SET joined_at = COALESCE(joined_at, now()) WHERE board_id = $1 AND user_id = $2`, [boardId, userId]);
      if (!joined.rowCount) throw notFound();
      await tellPeople(client, boardId, this.deps.publicUrl);
      return waits;
    });
    await this.tellAnswered('joint_joined', userId, boardId, asker);
    return this.open(userId, boardId);
  }

  /** The board, or what changed on it after `since`, and a place in its room of the live connection. 404 JOINT_NOT_FOUND. */
  async open(userId: string, boardId: string, since = 0): Promise<JointView> {
    const read = await inTransaction(this.pool, async (client) => {
      const r = await client.query<BoardRow>(
        `SELECT b.id, b.starter_id, b.status, b.paper, b.seq, b.laid, b.post_id FROM joint_boards b
          WHERE b.id = $1 AND EXISTS (SELECT 1 FROM joint_people p WHERE p.board_id = b.id AND p.user_id = $2 AND p.joined_at IS NOT NULL) FOR SHARE OF b`,
        [boardId, userId],
      );
      const board = r.rows[0];
      if (!board) throw notFound();
      const waits = (await saidOn(client, boardId)).find((s) => s.user_id === userId && s.state === 'held')?.key ?? null;
      return { board, things: await thingsOf(client, boardId, since), pages: await pagesOf(client, boardId), people: await this.people(client, boardId), waits };
    });
    const { board, things } = read;
    if (board.status === 'open') await this.deps.realtime.invite(jointRoom(boardId), userId, ROOM_SECONDS);
    const waiting = things.filter((t) => t.state === 'held' && t.user_id === userId && t.media_key).map((t) => t.media_key!);
    if (read.waits) waiting.push(read.waits);
    const own = waiting.length > 0 && this.deps.pictures ? await this.deps.pictures.ownerLinks(waiting) : undefined;
    const people = read.waits && own ? await this.people(this.pool, boardId, own) : read.people;
    return {
      id: board.id,
      status: board.status,
      starter: board.starter_id,
      paper: board.paper,
      seq: board.seq,
      people,
      pages: read.pages,
      things: things.map((t) => thingSent(t, this.deps.publicUrl, own)),
      postId: board.post_id,
    };
  }

  /**
   * Keeps a batch of one person's changes, each on its own: one that cannot be is answered with why, and the others stand.
   * Sending a batch again changes nothing, since a thing carries its own id. Whoever changes something is no longer done.
   */
  async change(userId: string, boardId: string, changes: readonly JointChange[]): Promise<JointChanged> {
    const asked = changes.slice(0, JOINT_BATCH_MAX);
    // Pictures are locked before the board, the order a picture's check takes them in (boards.ts `picturesDecided`).
    const [ids, keys] = [asked.flatMap((c) => ('take' in c ? [c.take] : [])), asked.flatMap((c) => ('put' in c && c.put.kind === 'photo' ? [c.put.mediaKey] : []))];
    const taken = await this.pool.query<{ media_key: string }>(`SELECT media_key FROM joint_things WHERE board_id = $1 AND id = ANY($2::uuid[]) AND media_key IS NOT NULL`, [boardId, ids]);
    return inTransaction(this.pool, async (client) => {
      await lockPictures(client, [...keys, ...taken.rows.map((t) => t.media_key)]);
      const board = await this.locked(client, boardId, userId);
      const hand = await this.handOn(client, board, userId, asked);
      const refused: JointChanged['refused'] = [];
      for (const [at, change] of asked.entries()) {
        const why = await this.apply(client, hand, change);
        if (why) refused.push({ at, why });
      }
      if (hand.changed.size === 0 && !hand.repaged) return { from: board.seq, seq: board.seq, things: [], refused };

      const seq = board.seq + 1;
      if (hand.repaged) await writePages(client, boardId, hand.pages);
      await writeThings(client, boardId, userId, seq, [...hand.changed].map((id) => hand.things.get(id)!));
      await client.query(`UPDATE joint_boards SET seq = $2, laid = $3, updated_at = now() WHERE id = $1`, [boardId, seq, hand.laid]);
      const things = (await thingsOf(client, boardId, board.seq)).map((t) => thingSent(t, this.deps.publicUrl));
      const pages = hand.repaged ? { pages: hand.pages } : {};
      tellBoardAfter(client, boardId, { type: 'joint_things', from: board.seq, seq, by: userId, things, ...pages });
      const undone = await client.query(`UPDATE joint_people SET ready_at = NULL WHERE board_id = $1 AND user_id = $2 AND ready_at IS NOT NULL`, [boardId, userId]);
      if (undone.rowCount) await tellPeople(client, boardId, this.deps.publicUrl);
      return { from: board.seq, seq, things, ...pages, refused };
    });
  }

  /**
   * Puts somebody's own recording on it in place of the one they had, or takes that off (null). The first few of theirs wait
   * for a person, as on any post. Whoever changes it is no longer done. 404 JOINT_NOT_FOUND, 422 INVALID_AUDIO.
   */
  async speak(userId: string, boardId: string, key: string | null): Promise<JointSpoken> {
    return inTransaction(this.pool, async (client) => {
      // A recording is locked before the board, as a picture is (`change`).
      if (key) await lockPictures(client, [key]);
      const board = await this.locked(client, boardId, userId);
      if (key && !(await voiceAttachable(client, userId, key))) throw new AppError('INVALID_AUDIO', 422, 'attach audio uploaded via /media/voice first');
      const put = await client.query(
        `UPDATE joint_people SET voice_key = $3, ready_at = NULL WHERE board_id = $1 AND user_id = $2 AND voice_key IS DISTINCT FROM $3::text`,
        [boardId, userId, key],
      );
      if (!put.rowCount) return { from: board.seq, seq: board.seq, people: await this.people(client, boardId) };
      if (key) await this.deps.pictures?.holdVoice(client, userId, key, null);
      const seq = board.seq + 1;
      await client.query(`UPDATE joint_boards SET seq = $2, updated_at = now() WHERE id = $1`, [boardId, seq]);
      tellBoardAfter(client, boardId, { type: 'joint_things', from: board.seq, seq, by: userId, things: [] });
      await tellPeople(client, boardId, this.deps.publicUrl);
      return { from: board.seq, seq, people: await this.people(client, boardId) };
    });
  }

  /** Whoever started it lays it on another paper, all its pages at once. 403 JOINT_NOT_YOURS. */
  async repaper(userId: string, boardId: string, paper: unknown): Promise<{ seq: number; paper: LetterPaper }> {
    const sheet = paperOf(paper);
    return inTransaction(this.pool, async (client) => {
      const board = await this.locked(client, boardId, userId);
      if (board.starter_id !== userId) throw notStarter();
      const seq = board.seq + 1;
      await client.query(`UPDATE joint_boards SET paper = $2::jsonb, seq = $3, updated_at = now() WHERE id = $1`, [boardId, JSON.stringify(sheet), seq]);
      tellBoardAfter(client, boardId, { type: 'joint_things', from: board.seq, seq, by: userId, things: [], paper: sheet });
      return { seq, paper: sheet };
    });
  }

  /** Says one is done with one's part, or not yet. */
  async ready(userId: string, boardId: string, yes: boolean): Promise<{ people: JointPerson[] }> {
    return inTransaction(this.pool, async (client) => {
      await this.locked(client, boardId, userId);
      await client.query(`UPDATE joint_people SET ready_at = CASE WHEN $3 THEN COALESCE(ready_at, now()) END WHERE board_id = $1 AND user_id = $2`, [boardId, userId, yes]);
      await tellPeople(client, boardId, this.deps.publicUrl);
      return { people: await this.people(client, boardId) };
    });
  }

  /**
   * Posts it as it is at `seq`, by whoever started it, once everybody else with something on it is done. Who was asked and
   * never came, or came and neither laid nor said anything, is not in it. 409 JOINT_CHANGED or JOINT_NOT_READY, 422 as any post is refused.
   */
  async post(userId: string, boardId: string, input: { seq: number; tags?: readonly string[]; replyRule?: ReplyRule }): Promise<{ postId: string; held: boolean } | { problem: PostRejection }> {
    const board = await this.hereOr404(this.pool, boardId, userId);
    if (board.starter_id !== userId) throw notStarter();
    if (board.status !== 'open') throw notFound();
    const [things, pages, people, said] = await Promise.all([thingsOf(this.pool, boardId), pagesOf(this.pool, boardId), this.people(this.pool, boardId), saidOn(this.pool, boardId)]);
    const madeWith = makersOf(userId, things, said);
    const waiting = people.filter((p) => madeWith.includes(p.id) && !p.ready).map((p) => p.id);
    if (waiting.length > 0) throw notReady(waiting);
    if (board.seq !== input.seq) throw changed(board.seq);

    const { decor, mediaKeys } = boundOf(board, pages, things);
    const refused = await this.deps.gate.check(userId, postWords({ decor }));
    if (refused) throw new AppError(refused.code, refused.status, refused.message, refused.retryAfterSec ? { retryAfterSec: refused.retryAfterSec } : undefined);
    let present: string[] = [];
    const made = await this.deps.library.create(
      userId,
      'user',
      // One person's own is an ordinary post of theirs, and so is what they say on it.
      { body: '', decor, media: mediaKeys.map((mediaKey) => ({ mediaKey })), tags: input.tags, replyRule: input.replyRule, ...(madeWith.length === 0 && said[0] ? { audioMediaId: said[0].key } : {}) },
      {
        madeWith,
        voices: madeWith.length > 0 ? said.map(({ key, state }) => ({ key, held: state === 'held' })) : [],
        confirm: async (client, postId) => {
          present = await this.seal(client, board, postId, madeWith);
        },
      },
    );
    if (!made.ok) return { problem: made.reason === 'invalid' ? made.problem : { code: 'EMPTY_POST' } };
    const { post } = made;
    tellBoardAfter(this.pool, boardId, { type: 'joint_posted', postId: post.id });
    partFromBoardAfter(this.pool, boardId, present);
    await this.deps.gate.passed(userId, { surface: 'library', contentType: 'post', contentRef: post.id, text: postWords({ decor }) });
    if (post.status === 'published') await this.tellPosted(userId, post.id, madeWith);
    return { postId: post.id, held: post.status === 'held' };
  }

  /**
   * Closes a board into its post, in the post's own transaction, unless it moved on while the post was being checked.
   * Answers with everybody who was on it, to be told once that has committed.
   */
  private async seal(client: pg.PoolClient, was: BoardRow, postId: string, madeWith: readonly string[]): Promise<string[]> {
    const now = await lockBoard(client, was.id);
    if (!now || now.status !== 'open') throw notFound();
    if (now.seq !== was.seq) throw changed(now.seq);
    const people = await client.query<{ user_id: string; ready: boolean }>(`SELECT user_id, ready_at IS NOT NULL AS ready FROM joint_people WHERE board_id = $1`, [was.id]);
    const waiting = people.rows.filter((p) => madeWith.includes(p.user_id) && !p.ready).map((p) => p.user_id);
    if (waiting.length > 0) throw notReady(waiting);
    // One person's own drawing is an ordinary post of theirs.
    if (madeWith.length === 0) await client.query(`DELETE FROM joint_boards WHERE id = $1`, [was.id]);
    else {
      await client.query(`UPDATE joint_boards SET status = 'posted', post_id = $2, updated_at = now() WHERE id = $1`, [was.id, postId]);
      await client.query(`DELETE FROM joint_people WHERE board_id = $1 AND user_id <> $2 AND user_id <> ALL($3::uuid[])`, [was.id, was.starter_id, madeWith]);
    }
    return people.rows.map((p) => p.user_id);
  }

  /**
   * Takes somebody and everything of theirs off a board, or off its post: themselves at any time, which also says no to
   * one they were asked onto, or anybody by whoever started it. 404 JOINT_NOT_FOUND, 403 JOINT_NOT_YOURS.
   */
  async out(userId: string, boardId: string, whoId: string): Promise<void> {
    let asker: string | null = null;
    await this.withPicturesLocked(boardId, whoId, async (client) => {
      const board = await lockBoard(client, boardId);
      const here = board && (await client.query(`SELECT 1 FROM joint_people WHERE board_id = $1 AND user_id = $2`, [boardId, userId])).rowCount;
      if (!board || !here) throw notFound();
      if (whoId === board.starter_id || (whoId !== userId && userId !== board.starter_id)) throw notStarter();
      asker = whoId === userId && board.status === 'open' ? await this.askerOf(client, board, userId) : null;
      if (!(await takeOut(client, board, whoId))) throw notFound();
      if (board.status === 'open') await tellPeople(client, boardId, this.deps.publicUrl);
    });
    await this.tellAnswered('joint_declined', userId, boardId, asker);
  }

  /** The same from the post, by whoever is in it. 404 JOINT_NOT_FOUND. */
  async outOfPost(userId: string, postId: string): Promise<void> {
    const r = await this.pool.query<{ id: string }>(`SELECT id FROM joint_boards WHERE post_id = $1`, [postId]);
    if (!r.rows[0]) throw notFound();
    await this.out(userId, r.rows[0].id, userId);
  }

  /** Throws an open board away with everything on it, by whoever started it. 404 JOINT_NOT_FOUND, 403 JOINT_NOT_YOURS. */
  async drop(userId: string, boardId: string): Promise<void> {
    const letGo = await inTransaction(this.pool, async (client) => {
      const board = await this.locked(client, boardId, userId);
      if (board.starter_id !== userId) throw notStarter();
      return letGoOfPictures(client, await dropBoards(client, [boardId]));
    });
    await finishPictures(this.pool, this.deps.storage(), letGo, this.deps.log);
  }

  /**
   * A block parts the two on every board they share: whoever started it stays, and otherwise the person who blocked goes,
   * so nobody is told who blocked whom. The post of one already up loses that part as well.
   */
  async onBlock(blockerId: string, blockedId: string): Promise<void> {
    await this.part(blockerId, blockedId, '');
  }

  /** Friends no more: where the two may no longer be on one board (an adult and a teen, say), they are parted there the same way. */
  async onUnfriend(userId: string, otherId: string): Promise<void> {
    await this.part(userId, otherId, ` AND b.status = 'open' AND NOT EXISTS (SELECT 1 FROM users ua, users ub WHERE ua.id = $1 AND ub.id = $2 AND ${mayMeetSql('ua', 'ub')})`);
  }

  private async part(one: string, other: string, only: string): Promise<void> {
    const shared = await this.pool.query<{ id: string; starter_id: string }>(
      `SELECT b.id, b.starter_id FROM joint_boards b
        WHERE EXISTS (SELECT 1 FROM joint_people p WHERE p.board_id = b.id AND p.user_id = $1) AND EXISTS (SELECT 1 FROM joint_people p WHERE p.board_id = b.id AND p.user_id = $2)${only}`,
      [one, other],
    );
    for (const { id, starter_id: starter } of shared.rows) {
      const goes = starter === one ? other : one;
      await this.withPicturesLocked(id, goes, async (client) => {
        const board = await lockBoard(client, id);
        if (board && (await takeOut(client, board, goes)) && board.status === 'open') await tellPeople(client, id, this.deps.publicUrl);
      });
    }
  }

  /** Runs `work` with somebody's pictures on a board locked first, the order a picture's check takes them in. */
  private withPicturesLocked<T>(boardId: string, userId: string, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    return inTransaction(this.pool, async (client) => {
      const r = await client.query<{ media_key: string }>(`SELECT media_key FROM joint_things WHERE board_id = $1 AND user_id = $2 AND media_key IS NOT NULL`, [boardId, userId]);
      await lockPictures(client, r.rows.map((t) => t.media_key));
      return work(client);
    });
  }

  private async people(db: Executor, boardId: string, own?: ReadonlyMap<string, string>): Promise<JointPerson[]> {
    return (await peopleOf(db, [boardId], this.deps.publicUrl, own)).get(boardId) ?? [];
  }

  /** The open board, locked, for somebody who is on it. 404 JOINT_NOT_FOUND. */
  private async locked(client: Executor, boardId: string, userId: string): Promise<BoardRow> {
    const board = await lockBoard(client, boardId);
    if (!board || board.status !== 'open') throw notFound();
    const here = await client.query(`SELECT 1 FROM joint_people WHERE board_id = $1 AND user_id = $2 AND joined_at IS NOT NULL`, [boardId, userId]);
    if (!here.rowCount) throw notFound();
    return board;
  }

  private async hereOr404(db: Executor, boardId: string, userId: string): Promise<BoardRow> {
    const r = await db.query<BoardRow>(
      `SELECT b.id, b.starter_id, b.status, b.paper, b.seq, b.laid, b.post_id FROM joint_boards b JOIN joint_people p ON p.board_id = b.id
        WHERE b.id = $1 AND p.user_id = $2 AND p.joined_at IS NOT NULL`,
      [boardId, userId],
    );
    if (!r.rows[0]) throw notFound();
    return r.rows[0];
  }

  /** Whether this person may be on the board with everybody who is, or is asked. */
  private async fits(db: Executor, boardId: string, userId: string): Promise<boolean> {
    const r = await db.query(
      `SELECT 1 FROM joint_people p JOIN users o ON o.id = p.user_id JOIN users t ON t.id = $2 WHERE p.board_id = $1 AND o.id <> t.id AND NOT ${mayMeetSql('t', 'o')} LIMIT 1`,
      [boardId, userId],
    );
    return r.rowCount === 0;
  }

  /** Asks `friendId` onto the board, inside the caller's transaction and under its lock, after every check. */
  private async addAsked(client: Executor, boardId: string, askerId: string, friendId: string): Promise<void> {
    const r = await client.query<{ friends: boolean; can: boolean; open: number }>(
      `SELECT ${areFriendsSql('$1::uuid', 'u.id')} AS friends, ${canJoinSql('u')} AS can, ${openCountSql('u.id', '$3')} AS open FROM users u WHERE u.id = $2`,
      [askerId, friendId, boardId],
    );
    const them = r.rows[0];
    if (!them?.friends || !them.can) throw cantAsk('not_friends');
    if (!(await parentalAllows(client, friendId, 'posts'))) throw cantAsk('switch');
    if (!(await this.fits(client, boardId, friendId))) throw cantAsk('not_with_everyone');
    if (them.open >= JOINT_OPEN_MAX) throw new AppError('JOINT_THEY_HAVE_MANY', 409, `a person is on ${JOINT_OPEN_MAX} open boards at most`, { max: JOINT_OPEN_MAX });
    const size = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM joint_people WHERE board_id = $1`, [boardId]);
    if (size.rows[0]!.n >= JOINT_PEOPLE_MAX) throw full();
    const put = await client.query(`INSERT INTO joint_people (board_id, user_id, asked_at, asked_by) VALUES ($1, $2, clock_timestamp(), $3) ON CONFLICT DO NOTHING`, [boardId, friendId, askerId]);
    if (!put.rowCount) throw new AppError('JOINT_ALREADY_IN', 409, 'this person is on it or asked already');
  }

  /** Tells these people, by push and in their notifications; one that fails leaves everything as it is. */
  private async tell(kind: 'joint_ask' | 'joint_joined' | 'joint_declined' | 'joint_posted', fromId: string, to: readonly string[], data: Record<string, string>): Promise<void> {
    if (!this.deps.notices || to.length === 0) return;
    const who = await this.pool.query<{ name: string }>(`SELECT COALESCE(display_name, username::text) AS name FROM users WHERE id = $1`, [fromId]);
    const fromName = who.rows[0]?.name ?? 'Hevalo';
    for (const id of to) {
      await this.deps.notices.push(id, { category: 'friends', ...noticeText({ kind, fromName }), data: { kind, fromName, fromUserId: fromId, ...data } }).catch(() => undefined);
    }
  }

  private tellAsked(askerId: string, boardId: string, asked: readonly string[]): Promise<void> {
    return this.tell('joint_ask', askerId, asked, { boardId });
  }

  /** Who waits for this person's answer: whoever asked them, or the starter once that one has left; null once they answered. */
  private async askerOf(client: Executor, board: BoardRow, userId: string): Promise<string | null> {
    const r = await client.query<{ asker: string | null }>(
      `SELECT a.user_id AS asker FROM joint_people p LEFT JOIN joint_people a ON a.board_id = p.board_id AND a.user_id = p.asked_by
        WHERE p.board_id = $1 AND p.user_id = $2 AND p.joined_at IS NULL`,
      [board.id, userId],
    );
    return r.rows[0] ? (r.rows[0].asker ?? board.starter_id) : null;
  }

  /** Tells whoever asked that their friend said yes, or that they can't this time. */
  private async tellAnswered(kind: 'joint_joined' | 'joint_declined', friendId: string, boardId: string, askerId: string | null): Promise<void> {
    if (askerId) await this.tell(kind, friendId, [askerId], { boardId });
  }

  private tellPosted(starterId: string, postId: string, makers: readonly string[]): Promise<void> {
    return this.tell('joint_posted', starterId, makers, { postId, postType: 'library' });
  }

  /** What one person's batch is worked out on: the board's pages, how full each is, and the things it touches. */
  private async handOn(client: Executor, board: BoardRow, userId: string, changes: readonly JointChange[]): Promise<Hand> {
    const ids = changes.flatMap((c) => ('put' in c ? [c.put.id] : 'take' in c ? [c.take] : []));
    // A page taken away takes its adder's own things with it, so those are read too.
    const leaving = changes.flatMap((c) => ('takePage' in c ? [c.takePage] : []));
    const there = await client.query<ThingRow>(
      `SELECT id, user_id, page_id, kind, data, media_key, points, n, gone FROM joint_things WHERE board_id = $1 AND (id = ANY($2::uuid[]) OR (page_id = ANY($3::uuid[]) AND NOT gone))`,
      [board.id, ids, leaving],
    );
    const loads = await client.query<{ page_id: string; kind: JointKind; count: number; points: number }>(
      `SELECT page_id, kind, count(*)::int AS count, COALESCE(sum(points), 0)::int AS points FROM joint_things WHERE board_id = $1 AND NOT gone GROUP BY 1, 2`,
      [board.id],
    );
    const load = new Map<string, JointLoad>();
    let all: JointLoad = { ...NO_LOAD };
    for (const l of loads.rows) {
      let on = load.get(l.page_id) ?? { ...NO_LOAD };
      for (let i = 0; i < l.count; i += 1) [on, all] = [loadWith(on, l.kind), loadWith(all, l.kind)];
      load.set(l.page_id, { ...on, points: on.points + l.points });
      all = { ...all, points: all.points + l.points };
    }
    return { userId, pages: await pagesOf(client, board.id), repaged: false, things: new Map(there.rows.map((t) => [t.id, t])), changed: new Set(), load, all, laid: board.laid };
  }

  /** One change worked into the hand, or why it cannot be. */
  private async apply(client: pg.PoolClient, hand: Hand, change: JointChange): Promise<JointRefusal | null> {
    if ('put' in change) return this.put(client, hand, change.put);
    if ('take' in change) {
      const thing = hand.things.get(change.take);
      if (!thing || thing.gone) return null;
      if (thing.user_id !== hand.userId) return 'not-yours';
      await this.take(client, hand, thing);
      return null;
    }
    if ('addPage' in change) {
      if (!isJointId(change.addPage)) return 'shape';
      if (hand.pages.some((p) => p.id === change.addPage)) return null;
      if (hand.pages.length >= JOINT_PAGES_MAX) return 'too-many-pages';
      const at = change.at ?? hand.pages.length;
      hand.pages = [...hand.pages.slice(0, at), { id: change.addPage, by: hand.userId }, ...hand.pages.slice(at)];
      hand.repaged = true;
      return null;
    }
    const page = hand.pages.find((p) => p.id === change.takePage);
    if (!page) return null;
    if (page.by !== hand.userId) return 'not-yours';
    const on = [...hand.things.values()].filter((t) => t.page_id === page.id && !t.gone);
    if (hand.pages.length === 1 || on.some((t) => t.user_id !== hand.userId)) return 'page-stays';
    for (const thing of on) await this.take(client, hand, thing);
    hand.pages = hand.pages.filter((p) => p !== page);
    hand.repaged = true;
    return null;
  }

  private async take(client: pg.PoolClient, hand: Hand, thing: ThingRow): Promise<void> {
    if (thing.media_key) await releasePostPictures(client, [thing.media_key]);
    lay(hand, thing, -1);
    hand.things.set(thing.id, { ...thing, gone: true, data: null, media_key: null, points: 0 });
    hand.changed.add(thing.id);
  }

  private async put(client: pg.PoolClient, hand: Hand, asked: JointWhat & { id: string; page: string }): Promise<JointRefusal | null> {
    const checked = checkJointWhat(asked);
    if (!checked.ok) return checked.problem;
    const what = this.said(checked.value);
    if (!isJointId(asked.id)) return 'shape';
    if (what.kind === 'sticker') {
      const was = hand.things.get(asked.id)?.data as { kind?: string } | null | undefined;
      await assertOwnStickers(client, hand.userId, [what.sticker.kind], was?.kind ? [was.kind] : []);
    }
    if (!hand.pages.some((p) => p.id === asked.page)) return 'page-gone';
    const there = hand.things.get(asked.id);
    if (there && there.user_id !== hand.userId) return 'not-yours';
    if (there && there.kind !== what.kind) return 'shape';
    if (!there && hand.laid >= LAID_MAX) return 'too-many-strokes';
    const next: ThingRow = {
      id: asked.id,
      user_id: hand.userId,
      page_id: asked.page,
      kind: what.kind,
      data: what.kind === 'photo' ? what.photo : what.kind === 'line' ? what.line : what.kind === 'note' ? what.note : what.sticker,
      media_key: what.kind === 'photo' ? what.mediaKey : null,
      points: pointsOf(what),
      n: there?.n ?? hand.laid + 1,
      gone: false,
    };
    // Weighed without what it takes the place of, which is put back when there is no room.
    if (there && !there.gone) lay(hand, there, -1);
    lay(hand, next, 1);
    const undo = (why: JointRefusal): JointRefusal => {
      lay(hand, next, -1);
      if (there && !there.gone) lay(hand, there, 1);
      return why;
    };
    const tooMuch = jointFull(hand.load.get(next.page_id)!, hand.all);
    if (tooMuch) return undo(tooMuch);
    if (next.media_key && next.media_key !== there?.media_key) {
      if (there && !there.gone) return undo('picture');
      const claim = await claimPostPictures(client, hand.userId, [next.media_key]);
      if (!claim.ok) return undo('picture');
    }
    if (!there) hand.laid += 1;
    hand.things.set(next.id, next);
    hand.changed.add(next.id);
    return null;
  }

  /** A note as it may be read by the others: words the chat filter masks are masked here too. */
  private said(what: JointWhat): JointWhat {
    return what.kind === 'note' && this.deps.moderation ? { ...what, note: { ...what.note, text: this.deps.moderation.filter(what.note.text).masked } } : what;
  }
}

interface Hand {
  userId: string;
  pages: JointPage[];
  repaged: boolean;
  things: Map<string, ThingRow>;
  changed: Set<string>;
  load: Map<string, JointLoad>;
  all: JointLoad;
  laid: number;
}

/** Counts a thing onto its page and the board, or off them. */
function lay(hand: Hand, thing: Pick<ThingRow, 'page_id' | 'kind' | 'points'>, by: 1 | -1): void {
  hand.load.set(thing.page_id, loadWith(hand.load.get(thing.page_id) ?? NO_LOAD, thing.kind, thing.points, by));
  hand.all = loadWith(hand.all, thing.kind, thing.points, by);
}

/** A board's paper as received, held to a letter's rules. 422 JOINT_PAPER. */
function paperOf(raw: unknown): LetterPaper {
  const checked = checkLetterDecor({ paper: raw }, { strokes: false });
  if (!checked.ok) throw new AppError('JOINT_PAPER', 422, 'no such paper');
  return checked.value.paper;
}

async function writePages(client: Executor, boardId: string, pages: readonly JointPage[]): Promise<void> {
  await client.query(`DELETE FROM joint_pages WHERE board_id = $1`, [boardId]);
  await client.query(
    `INSERT INTO joint_pages (board_id, id, added_by, place) SELECT $1, t.id, t.added_by, t.place - 1 FROM unnest($2::uuid[], $3::uuid[]) WITH ORDINALITY AS t(id, added_by, place)`,
    [boardId, pages.map((p) => p.id), pages.map((p) => p.by)],
  );
}

async function writeThings(client: Executor, boardId: string, userId: string, seq: number, things: readonly ThingRow[]): Promise<void> {
  if (things.length === 0) return;
  await client.query(
    `INSERT INTO joint_things (board_id, id, user_id, page_id, kind, data, media_key, points, n, seq, gone)
     SELECT $1, t.id, $2, t.page_id, t.kind, t.data, t.media_key, t.points, t.n, $3, t.gone
       FROM jsonb_to_recordset($4::jsonb) AS t(id uuid, page_id uuid, kind text, data jsonb, media_key text, points int, n int, gone boolean)
     ON CONFLICT (board_id, id) DO UPDATE SET page_id = EXCLUDED.page_id, data = EXCLUDED.data, media_key = EXCLUDED.media_key,
            points = EXCLUDED.points, seq = EXCLUDED.seq, gone = EXCLUDED.gone
      WHERE joint_things.user_id = EXCLUDED.user_id`,
    [boardId, userId, seq, JSON.stringify(things.map(({ user_id: _by, ...t }) => t))],
  );
}

/** Throws away open boards nobody has touched for `JOINT_QUIET_DAYS`, and says how many. Safe to run twice at once. */
export async function deleteQuietBoards(pool: pg.Pool, storage: MediaStorage | null, log?: JointDeps['log']): Promise<number> {
  const { gone, letGo } = await inTransaction(pool, async (client) => {
    const quiet = await client.query<{ id: string }>(
      `SELECT id FROM joint_boards WHERE status = 'open' AND updated_at < now() - make_interval(days => $1) ORDER BY updated_at LIMIT 500 FOR UPDATE SKIP LOCKED`,
      [JOINT_QUIET_DAYS],
    );
    return { gone: quiet.rows.length, letGo: await letGoOfPictures(client, await dropBoards(client, quiet.rows.map((b) => b.id))) };
  });
  await finishPictures(pool, storage, letGo, log);
  return gone;
}
