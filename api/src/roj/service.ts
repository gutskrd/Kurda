/**
 * Roj on the server: sharing one, the tray of a person's own day and their friends', who opened it and how they
 * reacted, and the days they can still keep. A Roj is friends-only, and who sees which is decided by access.ts alone.
 * Nobody is told of a new one, a look or a reaction; their owner finds them on the Roj itself.
 */
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  ROJ_GROUNDS,
  ROJ_HOURS,
  ROJ_KEEP_DAYS,
  ROJ_PER_DAY_MAX,
  checkRojLayers,
  orderDays,
  rojWords,
  type NewRoj,
  type RojDay,
  type RojItem,
  type RojKept,
  type RojLayers,
  type RojLayersProblem,
  type RojReaction,
  type RojSeenBy,
  type RojTray,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { atKey } from '../feed/wallSql.js';
import { dailyLimitReached, lockPersonFor } from '../limits/limits.js';
import { checkPostPictures, claimPostPictures, type PictureClaimFailure } from '../media/postMedia.js';
import type { MediaStorage } from '../media/storage.js';
import { attachPostContext, type PictureReviewService } from '../moderation/pictures-service.js';
import { assertUnrestricted } from '../moderation/restrictions.js';
import { inTransaction } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import { liveSql, namedToSql, openToSql, rojGone, sharesWithSql, shownSql, takenDownSql } from './access.js';
import type { RojGate } from './gate.js';
import { itemColumnsSql, itemJoinsSql, toItems, toPerson, type ItemRow, type PersonRow, type PictureLinks } from './items.js';
import { MEMORIES_LOCK, dropEmptyMemories } from './memories.js';
import { finishPictures, letGoOfPictures, lockPictures, pictureKeys } from './pictures.js';

/** How many who opened a Roj its owner is shown, newest first. */
export const ROJ_SEEN_SHOWN = 200;
/** How many of the kept days one page has. */
export const ROJ_KEPT_PAGE = 30;

export interface RojDeps {
  gate: RojGate;
  pictures: Pick<PictureReviewService, 'ownerLinks'>;
  /** looked up when needed; null where no bucket is configured */
  storage: () => MediaStorage | null;
  log?: { warn(obj: unknown, msg: string): void };
}

/** 422 INVALID_ROJ: what was sent is no Roj; `problem` says what is wrong with it. */
function invalidRoj(problem: RojLayersProblem | 'pictures' | 'ground'): AppError {
  return new AppError('INVALID_ROJ', 422, 'this Roj cannot be shared as it is', { problem });
}

const CLAIM_MESSAGES: Readonly<Record<PictureClaimFailure, string>> = {
  INVALID_MEDIA: 'upload the picture first',
  MEDIA_IN_USE: 'this picture has already been shared',
};

/** A new Roj's pictures and ground, held to its kind, and its layers as they are kept. */
export function checkNewRoj(input: { kind: NewRoj['kind']; pictureKey?: string; faceKey?: string; ground?: string; layers?: unknown }): {
  keys: string[];
  ground: string | null;
  layers: RojLayers;
} {
  const { kind, pictureKey, faceKey, ground } = input;
  const keys = [pictureKey, faceKey].filter((k): k is string => k !== undefined);
  const asked = kind === 'words' ? 0 : kind === 'photo' ? 1 : 2;
  if (keys.length !== asked || new Set(keys).size !== asked || (asked > 0 && pictureKey === undefined)) throw invalidRoj('pictures');
  if (kind === 'words' ? !(ROJ_GROUNDS as readonly string[]).includes(ground ?? '') : ground !== undefined) throw invalidRoj('ground');
  const layers = checkRojLayers(input.layers, kind);
  if (!layers.ok) throw invalidRoj(layers.problem);
  return { keys, ground: ground ?? null, layers: layers.value };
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
   * The reader's own day and their friends', whoever has something new first. One statement however many friends they
   * have, and a second only while a person is checking a picture of the reader's own. A friend the reader muted stays
   * out of it, as they do on the wall.
   */
  async tray(userId: string, publicUrl: PublicUrl): Promise<RojTray> {
    const res = await this.pool.query<ItemRow & PersonRow>(
      `WITH friends AS MATERIALIZED (
         SELECT f.id FROM (
           SELECT CASE WHEN fr.user_lo = $1::uuid THEN fr.user_hi ELSE fr.user_lo END AS id
             FROM friendships fr WHERE fr.status = 'accepted' AND (fr.user_lo = $1::uuid OR fr.user_hi = $1::uuid)
         ) f
          WHERE EXISTS (SELECT 1 FROM roj_items r WHERE r.author_id = f.id AND ${liveSql('r')})
            AND NOT EXISTS (SELECT 1 FROM muted_users mu WHERE mu.user_id = $1::uuid AND mu.muted_id = f.id)
            AND ${sharesWithSql('f.id', '$1::uuid')}
       ), day AS (
         SELECT r.* FROM roj_items r WHERE r.author_id = $1::uuid AND ${liveSql('r')} AND NOT ${takenDownSql('r')}
         UNION ALL
         SELECT r.* FROM friends f JOIN roj_items r ON r.author_id = f.id WHERE ${liveSql('r')} AND ${shownSql('r')}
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
    return { own, friends: orderDays([...days.values()]) };
  }

  /**
   * Shares one. Everything that can refuse it comes before anything is counted or claimed, the pictures are claimed in
   * the transaction that adds it, and the day's count is kept apart from the rows, so deleting one makes no room.
   */
  async create(userId: string, input: Parameters<typeof checkNewRoj>[0], publicUrl: PublicUrl): Promise<RojItem> {
    const { keys, ground, layers } = checkNewRoj(input);
    // a media restriction also covers a picture uploaded before it
    if (keys.length > 0) await assertUnrestricted(this.pool, userId, 'media');
    const usable = await checkPostPictures(this.pool, userId, keys);
    if (!usable.ok) throw new AppError(usable.code, usable.code === 'MEDIA_IN_USE' ? 409 : 422, CLAIM_MESSAGES[usable.code]);
    const id = randomUUID();
    const words = rojWords(layers);
    await this.deps.gate.pace(userId);
    await this.deps.gate.words(userId, words, { type: 'roj', ref: id });

    const row = await inTransaction(this.pool, async (client) => {
      const counted = await client.query(
        `INSERT INTO roj_day_counts AS c (user_id, day) VALUES ($1, (now() AT TIME ZONE 'UTC')::date)
         ON CONFLICT (user_id, day) DO UPDATE SET made = c.made + 1 WHERE c.made < $2
         RETURNING made`,
        [userId, ROJ_PER_DAY_MAX],
      );
      if (!counted.rowCount) throw dailyLimitReached('roj_per_day', `at most ${ROJ_PER_DAY_MAX} a day`);
      const claim = await claimPostPictures(client, userId, keys);
      if (!claim.ok) throw new AppError(claim.code, claim.code === 'MEDIA_IN_USE' ? 409 : 422, CLAIM_MESSAGES[claim.code]);
      const held = claim.pictures.filter((p) => p.held).map((p) => p.key);
      await client.query(
        `INSERT INTO roj_items (id, author_id, kind, picture_key, face_key, ground, layers, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, now() + make_interval(hours => $9::int))`,
        [id, userId, input.kind, keys[0] ?? null, keys[1] ?? null, ground, JSON.stringify(layers), held.length > 0 ? 'held' : 'published', ROJ_HOURS],
      );
      await attachPostContext(client, held, words || null, id);
      const made = await client.query<ItemRow>(
        `SELECT ${itemColumnsSql('$2::uuid')} FROM roj_items r ${itemJoinsSql('$2::uuid')} WHERE r.id = $1`,
        [id, userId],
      );
      return made.rows[0]!;
    });
    await this.deps.gate.shared(userId);
    return (await toItems([row], userId, this.links(publicUrl)))[0]!;
  }

  /**
   * The owner's own, gone with who saw it, out of any memory, its pictures deleted (roj/pictures.ts). One moderation
   * took down is not theirs to delete: it stays for the appeal and goes with its days.
   */
  async remove(userId: string, id: string): Promise<void> {
    const letGo = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, MEMORIES_LOCK, userId);
      const found = await client.query<{ picture_key: string | null; face_key: string | null }>(
        `SELECT picture_key, face_key FROM roj_items WHERE id = $1 AND author_id = $2`,
        [id, userId],
      );
      if (!found.rows[0]) throw rojGone();
      const keys = pictureKeys(found.rows[0]);
      await lockPictures(client, keys);
      const gone = await client.query(`DELETE FROM roj_items r WHERE r.id = $1 AND NOT ${takenDownSql('r')}`, [id]);
      if (!gone.rowCount) throw rojGone();
      await dropEmptyMemories(client, userId);
      return letGoOfPictures(client, keys);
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

  /** Puts the reader's reaction on a friend's, swaps it, or takes it off; reacting is opening it too. */
  async react(userId: string, id: string, emoji: RojReaction | null): Promise<RojReaction | null> {
    const put = await this.pool.query(
      `INSERT INTO roj_seen (roj_id, viewer_id, reaction)
       SELECT r.id, $1::uuid, $3 FROM roj_items r
        WHERE r.id = $2::uuid AND r.author_id <> $1::uuid AND ${openToSql('r', '$1::uuid')}
       ON CONFLICT (roj_id, viewer_id) DO UPDATE SET reaction = EXCLUDED.reaction`,
      [userId, id, emoji],
    );
    if (!put.rowCount) throw rojGone();
    return emoji;
  }

  /** Who opened one, newest first, for its owner alone. */
  async seenBy(userId: string, id: string, publicUrl: PublicUrl): Promise<RojSeenBy[]> {
    const own = await this.pool.query(`SELECT 1 FROM roj_items r WHERE r.id = $1 AND r.author_id = $2 AND NOT ${takenDownSql('r')}`, [id, userId]);
    if (!own.rowCount) throw rojGone();
    const people = await this.pool.query<PersonRow & { id: string; seen_at: Date; reaction: RojReaction | null }>(
      `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key, s.seen_at, s.reaction
         FROM roj_seen s JOIN users u ON u.id = s.viewer_id
        WHERE s.roj_id = $1 AND ${namedToSql('u', '$2::uuid')}
        ORDER BY s.seen_at DESC, u.id LIMIT $3`,
      [id, userId, ROJ_SEEN_SHOWN],
    );
    return people.rows.map((p) => ({ user: toPerson(p.id, p, publicUrl), seenAt: p.seen_at.toISOString(), reaction: p.reaction }));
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
