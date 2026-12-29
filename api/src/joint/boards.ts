/**
 * The rows of posts made together: a board, who is on it, and what lies on its pages (shared joint.ts), read and changed
 * by everything that touches them: the service, a block, a picture's check, a closing account and the sweep. Every change
 * to what lies on a board takes its row's lock and its next number, so two never share one and none goes unseen.
 */
import {
  bindJoint,
  type JointEvent,
  type JointGone,
  type JointKind,
  type JointPage,
  type JointPerson,
  type JointPicture,
  type JointThing,
  type JointVoice,
  type JointWhat,
  type LetterPaper,
} from '@kurda/shared';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { remakePost, underReport } from '../library/service.js';
import { pictureStateSql, releasePostPictures } from '../media/postMedia.js';
import type { Executor } from '../moderation/tx.js';
import { partFromBoardAfter, tellBoardAfter } from './news.js';

export interface BoardRow {
  id: string;
  starter_id: string;
  status: 'open' | 'posted';
  paper: LetterPaper;
  seq: number;
  laid: number;
  post_id: string | null;
}

export interface ThingRow {
  id: string;
  user_id: string;
  page_id: string;
  kind: JointKind;
  data: unknown;
  media_key: string | null;
  points: number;
  n: number;
  gone: boolean;
}

/** A thing as read, with where its picture stands. */
export interface SeenThing extends ThingRow {
  state: 'clear' | 'held' | 'removed';
  width: number | null;
  height: number | null;
}

/** The board's row, locked until the transaction ends; null when there is none. */
export async function lockBoard(db: Executor, boardId: string): Promise<BoardRow | null> {
  const r = await db.query<BoardRow>(`SELECT id, starter_id, status, paper, seq, laid, post_id FROM joint_boards WHERE id = $1 FOR UPDATE`, [boardId]);
  return r.rows[0] ?? null;
}

/** What lies on the board, or what changed after `since`, things taken away among it. */
export async function thingsOf(db: Executor, boardId: string, since = 0): Promise<SeenThing[]> {
  const r = await db.query<SeenThing>(
    `SELECT t.id, t.user_id, t.page_id, t.kind, t.data, t.media_key, t.points, t.n, t.gone, ${pictureStateSql('m')} AS state, m.width, m.height
       FROM joint_things t LEFT JOIN media_uploads m ON m.key = t.media_key
      WHERE t.board_id = $1 AND ${since > 0 ? 't.seq > $2' : 'NOT t.gone AND $2::int >= 0'}
      ORDER BY t.n`,
    [boardId, since],
  );
  return r.rows;
}

export async function pagesOf(db: Executor, boardId: string): Promise<JointPage[]> {
  const r = await db.query<JointPage>(`SELECT id, added_by AS by FROM joint_pages WHERE board_id = $1 ORDER BY place`, [boardId]);
  return r.rows;
}

export const whatOf = (t: Pick<ThingRow, 'kind' | 'data' | 'media_key'>): JointWhat =>
  (t.kind === 'photo' ? { kind: 'photo', photo: t.data, mediaKey: t.media_key } : { kind: t.kind, [t.kind]: t.data }) as JointWhat;

/** A thing as a phone is sent it; a picture nobody may see yet comes without its file, which its owner is given on opening the board. */
export function thingSent(t: SeenThing, publicUrl: PublicUrl, own: ReadonlyMap<string, string> = new Map()): JointThing | JointGone {
  if (t.gone || t.state === 'removed') return { id: t.id, gone: true };
  const held = t.state === 'held';
  const picture: JointPicture | null = t.media_key
    ? { url: held ? (own.get(t.media_key) ?? null) : publicUrl(t.media_key), width: t.width, height: t.height, ...(held ? { held: true as const } : {}) }
    : null;
  return { ...whatOf(t), id: t.id, page: t.page_id, by: t.user_id, n: t.n, ...(picture ? { picture } : {}) };
}

/** Somebody's recording on a board. */
export interface SaidRow {
  user_id: string;
  key: string;
  state: 'clear' | 'held';
}

/** What is said on the board, as far as it was not taken down, in the order `peopleOf` has them. */
export async function saidOn(db: Executor, boardId: string): Promise<SaidRow[]> {
  const r = await db.query<SaidRow>(
    `SELECT p.user_id, v.key, ${pictureStateSql('v')} AS state
       FROM joint_people p JOIN joint_boards b ON b.id = p.board_id JOIN media_uploads v ON v.key = p.voice_key
      WHERE p.board_id = $1 AND ${pictureStateSql('v')} <> 'removed' ORDER BY p.user_id = b.starter_id DESC, p.joined_at, p.user_id`,
    [boardId],
  );
  return r.rows;
}

interface PersonRow {
  board_id: string;
  part: string;
  id: string;
  username: string;
  display_name: string | null;
  profile_photo_key: string | null;
  selected_avatar_key: string | null;
  joined: boolean;
  ready: boolean;
  voice: { key: string; ms: number | null; bars: string | null; state: 'clear' | 'held' | 'removed' } | null;
}

/** Somebody's recording as a phone is sent it; one that waits for a person comes without its file, as a picture does (`thingSent`). */
function voiceSent(voice: PersonRow['voice'], publicUrl: PublicUrl, own?: ReadonlyMap<string, string>): JointVoice | null {
  if (!voice || voice.state === 'removed') return null;
  const held = voice.state === 'held';
  return { url: held ? (own?.get(voice.key) ?? null) : publicUrl(voice.key), ms: voice.ms ?? 0, bars: voice.bars ?? '', ...(held ? { held: true as const } : {}) };
}

/** Who is on these boards or asked to them, whoever started each first, then in the order they came. */
export async function peopleOf(db: Executor, boardIds: readonly string[], publicUrl: PublicUrl, own?: ReadonlyMap<string, string>): Promise<Map<string, JointPerson[]>> {
  const out = new Map<string, JointPerson[]>();
  if (boardIds.length === 0) return out;
  const r = await db.query<PersonRow>(
    `SELECT p.board_id, p.id AS part, u.id, u.username::text AS username, u.display_name, u.profile_photo_key, u.selected_avatar_key,
            p.joined_at IS NOT NULL AS joined, p.ready_at IS NOT NULL AS ready,
            (SELECT jsonb_build_object('key', v.key, 'ms', v.sound_ms, 'bars', v.sound_bars, 'state', ${pictureStateSql('v')}) FROM media_uploads v WHERE v.key = p.voice_key) AS voice
       FROM joint_people p JOIN joint_boards b ON b.id = p.board_id JOIN users u ON u.id = p.user_id
      WHERE p.board_id = ANY($1::uuid[])
      ORDER BY p.user_id = b.starter_id DESC, p.joined_at NULLS LAST, p.asked_at, u.id`,
    [boardIds],
  );
  for (const p of r.rows) {
    const voice = voiceSent(p.voice, publicUrl, own);
    const person: JointPerson = {
      id: p.id,
      part: p.part,
      username: p.username,
      displayName: p.display_name,
      avatarUrl: resolveAvatarUrl(p.profile_photo_key, p.selected_avatar_key, publicUrl),
      asked: !p.joined,
      ready: p.ready,
      ...(voice ? { voice } : {}),
    };
    out.set(p.board_id, [...(out.get(p.board_id) ?? []), person]);
  }
  return out;
}

/** Tells everyone on the board who is on it now. */
export async function tellPeople(db: Executor, boardId: string, publicUrl: PublicUrl): Promise<void> {
  tellBoardAfter(db, boardId, { type: 'joint_people', people: (await peopleOf(db, [boardId], publicUrl)).get(boardId) ?? [] });
}

/** Everyone but whoever started it who has something in what the board would be, or is, as a post: laid on it, or said. */
export const makersOf = (starter: string, things: readonly Pick<ThingRow, 'user_id'>[], said: readonly Pick<SaidRow, 'user_id'>[]): string[] =>
  [...new Set([...things, ...said].map((t) => t.user_id))].filter((id) => id !== starter);

/** The post a board makes, from what lies on it that may be shown. */
export function boundOf(board: Pick<BoardRow, 'paper'>, pages: readonly JointPage[], things: readonly SeenThing[]): ReturnType<typeof bindJoint> {
  const shown = things.filter((t) => !t.gone && t.state !== 'removed');
  return bindJoint(board.paper, pages, shown.map((t) => ({ ...whatOf(t), n: t.n, by: t.user_id, page: t.page_id })));
}

/**
 * Takes somebody and everything of theirs off a board, inside the caller's transaction and under its lock: from an open
 * one for everybody at once, and from a posted one out of its post too, whose pictures stay for a report that is open. A
 * post its starter is left alone with is theirs from then on, and the board goes.
 */
export async function takeOut(db: Executor, board: BoardRow, userId: string): Promise<boolean> {
  const there = await db.query<{ voice_key: string | null }>(`DELETE FROM joint_people WHERE board_id = $1 AND user_id = $2 RETURNING voice_key`, [board.id, userId]);
  if (!there.rows[0]) return false;
  const seq = board.seq + 1;
  const photos = await db.query<{ media_key: string }>(`SELECT media_key FROM joint_things WHERE board_id = $1 AND user_id = $2 AND media_key IS NOT NULL`, [board.id, userId]);
  const theirs = await db.query<{ id: string }>(
    `UPDATE joint_things SET gone = true, data = NULL, media_key = NULL, points = 0, seq = $3 WHERE board_id = $1 AND user_id = $2 AND NOT gone RETURNING id`,
    [board.id, userId, seq],
  );
  const keys = photos.rows.map((p) => p.media_key);
  // A recording nothing uses any more is let go by the sweep (media/service.ts).
  const had = theirs.rows.length > 0 || there.rows[0].voice_key !== null;
  if (board.status === 'open') {
    await releasePostPictures(db, keys);
    if (had) {
      await db.query(`UPDATE joint_boards SET seq = $2, updated_at = now() WHERE id = $1`, [board.id, seq]);
      const event: JointEvent = { type: 'joint_things', from: board.seq, seq, by: userId, things: theirs.rows.map(({ id }) => ({ id, gone: true })) };
      tellBoardAfter(db, board.id, event);
    }
    partFromBoardAfter(db, board.id, [userId]);
    return true;
  }
  if (!board.post_id || !had) return true;
  const [things, said] = [await thingsOf(db, board.id), await saidOn(db, board.id)];
  const madeWith = makersOf(board.starter_id, things, said);
  const kept = await underReport(db, board.post_id);
  await remakePost(db, board.post_id, { ...boundOf(board, await pagesOf(db, board.id), things), madeWith, spoken: said.length > 0 });
  if (!kept) await releasePostPictures(db, keys);
  if (madeWith.length === 0) {
    await db.query(`UPDATE library_posts SET audio_media_id = $2 WHERE id = $1`, [board.post_id, said[0]?.key ?? null]);
    await db.query(`DELETE FROM joint_boards WHERE id = $1`, [board.id]);
  }
  return true;
}

/** Throws open boards away with everything on them, inside the caller's transaction, and answers with the keys of their pictures. */
export async function dropBoards(db: Executor, boardIds: readonly string[]): Promise<string[]> {
  if (boardIds.length === 0) return [];
  const people = await db.query<{ board_id: string; ids: string[] }>(`SELECT board_id, array_agg(user_id) AS ids FROM joint_people WHERE board_id = ANY($1::uuid[]) GROUP BY 1`, [
    boardIds,
  ]);
  const photos = await db.query<{ media_key: string }>(
    `SELECT t.media_key FROM joint_things t JOIN joint_boards b ON b.id = t.board_id WHERE b.id = ANY($1::uuid[]) AND b.status = 'open' AND t.media_key IS NOT NULL`,
    [boardIds],
  );
  await db.query(`DELETE FROM joint_boards WHERE id = ANY($1::uuid[]) AND status = 'open'`, [boardIds]);
  for (const p of people.rows) partFromBoardAfter(db, p.board_id, p.ids);
  return photos.rows.map((p) => p.media_key);
}

/** Takes the person this part is of off its board, if it is still open; a removal by the team (moderation/content-removal.ts). */
export async function takeOutPart(db: Executor, partId: string): Promise<void> {
  const r = await db.query<{ board_id: string; user_id: string }>(`SELECT board_id, user_id FROM joint_people WHERE id = $1::uuid`, [partId]);
  const part = r.rows[0];
  const board = part && (await lockBoard(db, part.board_id));
  if (!board) return;
  // What its starter laid goes with the board, which is theirs.
  if (part.user_id === board.starter_id && board.status === 'open') await releasePostPictures(db, await dropBoards(db, [board.id]));
  else await takeOut(db, board, part.user_id);
}
