/**
 * Roj on the server: sharing one, the tray of a person's own day and their friends', who opened it and how they
 * reacted (faces.ts), and the days they can still keep. A Roj is for friends unless its owner shared it with everyone, and who
 * sees which is decided by access.ts alone. The tray holds the days of friends and, of others the
 * reader follows, what they shared with everyone; anyone else's is opened from their face.
 * Nobody is told of a new one, a look or a reaction; their owner finds them on the Roj itself.
 */
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  ROJ_ANSWERS,
  ROJ_AUDIENCES,
  ROJ_GROUNDS,
  ROJ_HOURS,
  ROJ_KEEP_DAYS,
  ROJ_PER_DAY_MAX,
  checkRojLayers,
  orderDays,
  rojWords,
  settledRojWho,
  type NewRoj,
  type NewRojCard,
  type RojDay,
  type RojDayAnswer,
  type RojPerson,
  type RojItem,
  type RojKept,
  type RojLayers,
  type RojSeenBy,
  type RojTray,
  type RojWho,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { askOften } from '../db/often.js';
import { atKey } from '../feed/wallSql.js';
import { dailyLimitReached, lockPersonFor } from '../limits/limits.js';
import { checkPostPictures, claimPostPictures } from '../media/postMedia.js';
import type { MediaStorage } from '../media/storage.js';
import { attachPostContext, type PictureReviewService } from '../moderation/pictures-service.js';
import { assertUnrestricted } from '../moderation/restrictions.js';
import { inTransaction } from '../moderation/tx.js';
import { assertParentalAllowed } from '../parental/supervision.js';
import { AppError } from '../plugins/errors.js';
import { tellDay } from '../social/friend-news.js';
import { isKnownAdultAccount } from '../users/age.js';
import { invalidRoj, liveSql, namedToSql, openToSql, reactedJoinSql, rojGone, rojOwnerMinorSql, sharesWithSql, shownSql, takenDownSql } from './access.js';
import { makeRojCard, type GardenLook } from './cards.js';
import { dropFaces, nowFacesOn } from './faces.js';
import type { RojGate } from './gate.js';
import { itemColumnsSql, itemJoinsSql, toItems, toPerson, toReacted, type ItemRow, type PersonRow, type PictureLinks, type ReactedRow } from './items.js';
import { MEMORIES_LOCK, dropEmptyMemories } from './memories.js';
import { finishPictures, lockPictures, pictureKeys, pictureRefused, type Files } from './pictures.js';
import { assertOwnStickers } from '../stickers/access.js';
import type { RojVideos } from './videos.js';

/** How many who opened a Roj its owner is shown: those who reacted first, newest first. */
export const ROJ_SEEN_SHOWN = 200;
/** How many of the kept days one page has. */
export const ROJ_KEPT_PAGE = 30;

export interface RojDeps {
  gate: RojGate;
  garden: GardenLook;
  pictures: Pick<PictureReviewService, 'ownerLinks'>;
  videos: Pick<RojVideos, 'posters' | 'take' | 'claim' | 'prepareSoon'>;
  /** looked up when needed; null where no bucket is configured */
  storage: () => MediaStorage | null;
  log?: { warn(obj: unknown, msg: string): void };
}

/** A new Roj's pictures, ground and card, held to its kind, and its layers as they are kept. */
export function checkNewRoj(input: { kind: NewRoj['kind']; pictureKey?: string; faceKey?: string; ground?: string; card?: NewRojCard; videoId?: string; layers?: unknown }): {
  keys: string[];
  ground: string | null;
  layers: RojLayers;
} {
  const { kind, pictureKey, faceKey, ground, card } = input;
  const keys = [pictureKey, faceKey].filter((k): k is string => k !== undefined);
  const asked = { photo: 1, rubiru: 2, words: 0, card: 0, video: 0 }[kind];
  if (keys.length !== asked || new Set(keys).size !== asked || (asked > 0 && pictureKey === undefined)) throw invalidRoj('pictures');
  if (kind === 'words' ? !(ROJ_GROUNDS as readonly string[]).includes(ground ?? '') : ground !== undefined) throw invalidRoj('ground');
  if ((kind === 'card') !== (card !== undefined)) throw invalidRoj('card');
  if ((kind === 'video') !== (input.videoId !== undefined)) throw invalidRoj('video');
  const layers = checkRojLayers(input.layers, kind);
  if (!layers.ok) throw invalidRoj(layers.problem);
  return { keys, ground: ground ?? null, layers: layers.value };
}

/** Who one is for where the app did not say, as an older one does not: its owner saw no word of everyone. */
const FRIENDS: RojWho = { audience: 'friends', answers: 'friends' };

/** Who a new Roj, or one its owner thought again about, is for; 403 where somebody not known to be an adult asks for everyone. */
async function whoFor(pool: pg.Pool, userId: string, who: RojWho): Promise<RojWho> {
  if (who.audience === 'everyone' && !(await isKnownAdultAccount(pool, userId))) {
    throw new AppError('ROJ_FRIENDS_ONLY', 403, 'only an adult shares a day with everyone');
  }
  return settledRojWho(who, true);
}

/** Whether `to` lets anyone see it or answer it who could not before. */
function opensRoj(from: RojWho, to: RojWho): boolean {
  return ROJ_AUDIENCES.indexOf(to.audience) > ROJ_AUDIENCES.indexOf(from.audience) || ROJ_ANSWERS.indexOf(to.answers) < ROJ_ANSWERS.indexOf(from.answers);
}

export class RojService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: RojDeps,
  ) {}

  private links(publicUrl: PublicUrl): PictureLinks {
    return { publicUrl, ownerLinks: (keys) => this.deps.pictures.ownerLinks(keys) };
  }

  /**
   * The reader's own day, their friends', and what others they follow shared with everyone, whoever has something new first.
   * One statement however many they follow, and a second only while a person is checking a picture of the reader's own.
   * Somebody the reader muted stays out of it, as they do on the wall.
   */
  async tray(userId: string, publicUrl: PublicUrl): Promise<RojTray> {
    const res = await askOften<ItemRow & PersonRow>(
      this.pool,
      `WITH followed AS MATERIALIZED (
         SELECT f.* FROM (
           SELECT CASE WHEN fr.user_lo = $1::uuid THEN fr.user_hi ELSE fr.user_lo END AS id, fr.status = 'accepted' AS friend
             FROM friendships fr WHERE (fr.user_lo = $1::uuid OR fr.user_hi = $1::uuid) AND (fr.status = 'accepted' OR fr.requested_by = $1::uuid)
         ) f
          WHERE EXISTS (SELECT 1 FROM roj_items r WHERE r.author_id = f.id AND ${liveSql('r')})
            AND NOT EXISTS (SELECT 1 FROM muted_users mu WHERE mu.user_id = $1::uuid AND mu.muted_id = f.id)
       ), friends AS MATERIALIZED (
         SELECT f.id FROM followed f WHERE f.friend AND ${sharesWithSql('f.id', '$1::uuid')}
       ), day AS (
         SELECT r.* FROM roj_items r WHERE r.author_id = $1::uuid AND ${liveSql('r')} AND NOT ${takenDownSql('r')}
         UNION ALL
         SELECT r.* FROM friends f JOIN roj_items r ON r.author_id = f.id WHERE ${liveSql('r')} AND ${shownSql('r')}
         UNION ALL
         SELECT r.* FROM followed f JOIN roj_items r ON r.author_id = f.id WHERE NOT f.friend AND ${liveSql('r')} AND ${openToSql('r', '$1::uuid')}
       )
       SELECT ${itemColumnsSql('$1::uuid')}, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
         FROM day r JOIN users u ON u.id = r.author_id
         ${itemJoinsSql('$1::uuid')}
        ORDER BY r.created_at, r.id`,
      [userId],
    );
    const items = await toItems(res.rows, userId, this.links(publicUrl));
    const own: RojItem[] = [];
    const days = new Map<string, RojDay>();
    res.rows.forEach((row, i) => {
      if (row.author_id === userId) return void own.push(items[i]!);
      const day = days.get(row.author_id) ?? { user: toPerson(row.author_id, row, publicUrl), items: [] };
      day.items.push(items[i]!);
      days.set(row.author_id, day);
    });
    return { own, friends: orderDays([...days.values()]), videos: await this.deps.videos.posters() };
  }

  /** One person's day as the reader may see it: a friend's, or what somebody else shared with everyone. */
  async dayOf(userId: string, authorId: string, publicUrl: PublicUrl): Promise<RojDayAnswer> {
    const res = await this.pool.query<ItemRow & PersonRow>(
      `SELECT ${itemColumnsSql('$1::uuid')}, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
         FROM roj_items r JOIN users u ON u.id = r.author_id
         ${itemJoinsSql('$1::uuid')}
        WHERE r.author_id = $2::uuid AND r.author_id <> $1::uuid AND ${liveSql('r')} AND ${openToSql('r', '$1::uuid')}
        ORDER BY r.created_at, r.id`,
      [userId, authorId],
    );
    const first = res.rows[0];
    if (!first) return { day: null };
    return { day: { user: toPerson(authorId, first, publicUrl), items: await toItems(res.rows, userId, this.links(publicUrl)) } };
  }

  /** These, in the order given, as the reader may see them now; one they may no longer open is left out. */
  async some(userId: string, ids: readonly string[], publicUrl: PublicUrl): Promise<{ user: RojPerson; item: RojItem }[]> {
    if (ids.length === 0) return [];
    const res = await this.pool.query<ItemRow & PersonRow>(
      `SELECT ${itemColumnsSql('$1::uuid')}, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
         FROM roj_items r JOIN users u ON u.id = r.author_id
         ${itemJoinsSql('$1::uuid')}
        WHERE r.id = ANY($2::uuid[]) AND r.author_id <> $1::uuid AND ${liveSql('r')} AND ${openToSql('r', '$1::uuid')}
        ORDER BY array_position($2::uuid[], r.id)`,
      [userId, ids],
    );
    const items = await toItems(res.rows, userId, this.links(publicUrl));
    return res.rows.map((row, i) => ({ user: toPerson(row.author_id, row, publicUrl), item: items[i]! }));
  }

  /** The owner thinks again about who one is for. Those it no longer reaches are shown it no more; a reaction already there stays. */
  async setWho(userId: string, id: string, who: RojWho): Promise<RojWho> {
    const to = await whoFor(this.pool, userId, who);
    return inTransaction(this.pool, async (client) => {
      const mine = await client.query<RojWho>(
        `SELECT r.audience, r.answers FROM roj_items r WHERE r.id = $1 AND r.author_id = $2 AND NOT ${takenDownSql('r')} FOR UPDATE`,
        [id, userId],
      );
      if (!mine.rows[0]) throw rojGone();
      // letting more people in is sharing it, so what holds for that holds here; letting fewer in never waits on anything
      if (opensRoj(mine.rows[0], to)) {
        await assertUnrestricted(client, userId, 'post');
        await assertParentalAllowed(client, userId, 'posts');
      }
      await client.query(`UPDATE roj_items SET audience = $2, answers = $3, updated_at = now() WHERE id = $1`, [id, to.audience, to.answers]);
      return to;
    });
  }

  /**
   * Shares one. Everything that can refuse it comes before anything is counted or claimed, the pictures are claimed in
   * the transaction that adds it, and the day's count is kept apart from the rows, so deleting one makes no room.
   */
  async create(userId: string, input: Parameters<typeof checkNewRoj>[0] & { who?: RojWho }, publicUrl: PublicUrl): Promise<RojItem> {
    const { keys, ground, layers } = checkNewRoj(input);
    await assertOwnStickers(this.pool, userId, layers.stickers.map((s) => s.kind));
    const who = await whoFor(this.pool, userId, input.who ?? FRIENDS);
    const card = input.card ? await makeRojCard(this.pool, userId, input.card, this.deps.garden) : null;
    // a media restriction also covers a picture uploaded before it
    if (keys.length > 0 || input.videoId) await assertUnrestricted(this.pool, userId, 'media');
    const usable = await checkPostPictures(this.pool, userId, keys);
    if (!usable.ok) throw pictureRefused(usable.code);
    const id = randomUUID();
    const words = rojWords(layers);
    await this.deps.gate.pace(userId);
    await this.deps.gate.words(userId, words, { type: 'roj', ref: id });
    // last, since it takes the server a moment
    const video = input.videoId ? await this.deps.videos.take(userId, input.videoId) : null;

    const row = await inTransaction(this.pool, async (client) => {
      const counted = await client.query(
        `INSERT INTO roj_day_counts AS c (user_id, day) VALUES ($1, (now() AT TIME ZONE 'UTC')::date)
         ON CONFLICT (user_id, day) DO UPDATE SET made = c.made + 1 WHERE c.made < $2
         RETURNING made`,
        [userId, ROJ_PER_DAY_MAX],
      );
      if (!counted.rowCount) throw dailyLimitReached('roj_per_day', `at most ${ROJ_PER_DAY_MAX} a day`);
      const claim = await claimPostPictures(client, userId, keys);
      if (!claim.ok) throw pictureRefused(claim.code);
      const held = claim.pictures.filter((p) => p.held).map((p) => p.key);
      if (video) await this.deps.videos.claim(client, userId, video);
      await client.query(
        `INSERT INTO roj_items (id, author_id, kind, picture_key, face_key, ground, card, layers, status, audience, answers, expires_at, video_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11, now() + make_interval(hours => $12::int), $13)`,
        [
          id, userId, input.kind, keys[0] ?? null, keys[1] ?? null, ground, card && JSON.stringify(card), JSON.stringify(layers),
          held.length > 0 || video ? 'held' : 'published', who.audience, who.answers, ROJ_HOURS, video?.key ?? null,
        ],
      );
      await attachPostContext(client, held, words || null, id);
      const made = await client.query<ItemRow>(
        `SELECT ${itemColumnsSql('$2::uuid')} FROM roj_items r ${itemJoinsSql('$2::uuid')} WHERE r.id = $1`,
        [id, userId],
      );
      return made.rows[0]!;
    });
    await this.deps.gate.shared(userId);
    if (video) this.deps.videos.prepareSoon(id);
    else await tellDay(id);
    return (await toItems([row], userId, this.links(publicUrl)))[0]!;
  }

  /**
   * The owner's own, gone with who saw it, out of any memory, its pictures deleted (roj/pictures.ts), and so are the faces
   * friends took on the spot for it. One moderation
   * took down is not theirs to delete: it stays for the appeal and goes with its days.
   */
  async remove(userId: string, id: string): Promise<void> {
    const letGo = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, MEMORIES_LOCK, userId);
      const found = await client.query<Files>(
        `SELECT picture_key, face_key, video_key FROM roj_items WHERE id = $1 AND author_id = $2`,
        [id, userId],
      );
      if (!found.rows[0]) throw rojGone();
      const faces = await nowFacesOn(client, id);
      await lockPictures(client, [...pictureKeys(found.rows[0]), ...faces.map((f) => f.picture_key)]);
      // read again as it goes: a video may have got its first picture while this waited for the lock
      const gone = await client.query<Files>(`DELETE FROM roj_items r WHERE r.id = $1 AND NOT ${takenDownSql('r')} RETURNING r.picture_key, r.face_key, r.video_key`, [id]);
      if (!gone.rows[0]) throw rojGone();
      await dropEmptyMemories(client, userId);
      return dropFaces(client, faces, pictureKeys(gone.rows[0]));
    });
    await finishPictures(this.pool, this.deps.storage(), letGo, this.deps.log);
  }

  /** Marks what the reader opened; any that is their own, over, or was never shared with them is passed over. */
  async markSeen(userId: string, ids: readonly string[]): Promise<void> {
    await this.pool.query(
      `INSERT INTO roj_seen (roj_id, viewer_id)
       SELECT r.id, $1::uuid FROM roj_items r
        WHERE r.id = ANY($2::uuid[]) AND r.author_id <> $1::uuid AND ${openToSql('r', '$1::uuid')}
        ORDER BY r.id
       ON CONFLICT DO NOTHING`,
      [userId, ids],
    );
  }

  /** How far the reader got in somebody's video: the most of any time they watched it, and whether they ever saw its end. */
  async markWatched(userId: string, id: string, ms: number, ended: boolean): Promise<void> {
    await this.pool.query(
      `INSERT INTO roj_seen AS s (roj_id, viewer_id, watched_ms, ended)
       SELECT r.id, $1::uuid, LEAST($3::int, m.sound_ms), $4::boolean FROM roj_items r JOIN media_uploads m ON m.key = r.video_key
        WHERE r.id = $2::uuid AND r.author_id <> $1::uuid AND ${openToSql('r', '$1::uuid')}
       ON CONFLICT (roj_id, viewer_id) DO UPDATE SET watched_ms = GREATEST(s.watched_ms, EXCLUDED.watched_ms), ended = s.ended OR EXCLUDED.ended`,
      [userId, id, ms, ended],
    );
  }

  /** Who opened one, for its owner alone: those who reacted first, each newest first. An owner under 18 gets only those who reacted. */
  async seenBy(userId: string, id: string, publicUrl: PublicUrl): Promise<RojSeenBy[]> {
    const own = await this.pool.query(`SELECT 1 FROM roj_items r WHERE r.id = $1 AND r.author_id = $2 AND NOT ${takenDownSql('r')}`, [id, userId]);
    if (!own.rowCount) throw rojGone();
    const people = await this.pool.query<PersonRow & { id: string; seen_at: Date } & (ReactedRow | { reaction: null })>(
      `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key, s.seen_at, shown.*
         FROM roj_seen s JOIN users u ON u.id = s.viewer_id ${reactedJoinSql('s', 'shown')}
        WHERE s.roj_id = $1 AND ${namedToSql('u', '$2::uuid')} AND (shown.reaction IS NOT NULL OR NOT ${rojOwnerMinorSql('$2::uuid')})
        ORDER BY shown.reaction IS NULL, CASE WHEN shown.reaction IS NOT NULL THEN s.reacted_at END DESC NULLS LAST, s.seen_at DESC, u.id LIMIT $3`,
      [id, userId, ROJ_SEEN_SHOWN],
    );
    return people.rows.map((p) => ({
      user: toPerson(p.id, p, publicUrl),
      seenAt: p.seen_at.toISOString(),
      reacted: p.reaction === null ? null : toReacted(p, publicUrl),
    }));
  }

  /** The owner's own of the last ROJ_KEEP_DAYS, over or not, newest first: what they can put in a memory. */
  async kept(userId: string, before: string | undefined, publicUrl: PublicUrl): Promise<RojKept> {
    const res = await this.pool.query<ItemRow & { at_key: string }>(
      `SELECT ${itemColumnsSql('$1::uuid')}, ${atKey('r.created_at')} AS at_key
         FROM roj_items r ${itemJoinsSql('$1::uuid')}
        WHERE r.author_id = $1::uuid AND r.created_at > now() - make_interval(days => $2::int) AND NOT ${takenDownSql('r')}
          AND ($3::timestamptz IS NULL OR r.created_at < $3::timestamptz)
        ORDER BY r.created_at DESC, r.id LIMIT $4`,
      [userId, ROJ_KEEP_DAYS, before ?? null, ROJ_KEPT_PAGE + 1],
    );
    const page = res.rows.slice(0, ROJ_KEPT_PAGE);
    return { items: await toItems(page, userId, this.links(publicUrl)), next: res.rows.length > ROJ_KEPT_PAGE ? page.at(-1)!.at_key : null };
  }
}
