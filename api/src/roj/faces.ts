/**
 * The faces people react with (shared/src/roj-faces.ts): the ones a person keeps and uses again, and the ones taken on the
 * spot, each for one reaction and gone with it. A reaction is put on a `FaceSpot`: somebody else's Roj, by whoever its owner
 * lets answer it (access.ts `mayReactSql`), a post (social/post-reactions.ts), or a chat message (chat/reactions.ts). Who a face is shown to is the spot's to
 * say, and nothing is ever read out of it but whether it may be shown.
 */
import type pg from 'pg';
import {
  hasFace,
  ROJ_NOW,
  ROJ_REACTIONS,
  type MessageMark,
  type NewRojReaction,
  type RojFace,
  type RojMark,
  type RojReaction,
  type RojReactionPut,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { askOften } from '../db/often.js';
import { lockPersonFor } from '../limits/limits.js';
import { checkPostPictures, claimPostPictures } from '../media/postMedia.js';
import type { MediaStorage } from '../media/storage.js';
import { attachPostContext, type PictureReviewService } from '../moderation/pictures-service.js';
import { assertUnrestricted } from '../moderation/restrictions.js';
import { inTransaction, type Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import { answersClosed, faceStateSql, invalidRoj, mayReactSql, openToSql, rojGone, takenDownSql } from './access.js';
import { ownFaceUrl, type PictureState } from './items.js';
import { finishPictures, letGoOfPictures, lockPictures, pictureRefused, type LetGo } from './pictures.js';

/** Held by whatever changes a person's faces or a reaction of theirs, before any picture, so two requests at once queue. */
const FACES_LOCK = 'roj_faces';

export interface FaceDeps {
  pictures: Pick<PictureReviewService, 'ownerLinks'>;
  /** looked up when needed; null where no bucket is configured */
  storage: () => MediaStorage | null;
  log?: { warn(obj: unknown, msg: string): void };
}

export interface FaceRow {
  id: string;
  reaction: RojMark;
  picture_key: string;
  state: PictureState;
}

export const FACE_SQL = `SELECT f.id, f.reaction, f.picture_key, ${faceStateSql('f', 'm')} AS state FROM roj_faces f LEFT JOIN media_uploads m ON m.key = f.picture_key`;

/** What a reaction can be put on; a chat message also takes a few emoji that have no face. */
export interface FaceSpot<Mark extends MessageMark = RojMark> {
  /** the faces taken on the spot that `userId` has standing here: one at most, but for two requests at once */
  nowFaces(db: Executor, userId: string): Promise<FaceRow[]>;
  /** refuses by throwing what `userId` may not do here now, and keeps the place there until the transaction ends */
  open(db: Executor, userId: string, emoji: Mark | null): Promise<void>;
  /** writes down the reaction, or with null takes it off */
  put(db: pg.PoolClient, userId: string, emoji: Mark | null, faceId: string | null): Promise<void>;
}

/** Somebody else's Roj. Reacting to it is opening it too, and what is taken off leaves them among those who opened it. */
export const rojSpot = (rojId: string): FaceSpot => ({
  nowFaces: (db, userId) => nowFacesOn(db, rojId, userId),
  open: async (db, userId, emoji) => {
    // held to the end, so its owner deleting it waits for the reaction, or this finds it gone
    const open = await db.query<{ may_react: boolean }>(
      `SELECT ${mayReactSql('r', '$1::uuid')} AS may_react FROM roj_items r WHERE r.id = $2::uuid AND r.author_id <> $1::uuid AND ${openToSql('r', '$1::uuid')} FOR KEY SHARE OF r`,
      [userId, rojId],
    );
    if (!open.rows[0]) throw rojGone();
    if (emoji !== null && !open.rows[0].may_react) throw answersClosed();
  },
  put: async (db, userId, emoji, faceId) => {
    await db.query(
      `INSERT INTO roj_seen (roj_id, viewer_id, reaction, face_id, reacted_at)
       VALUES ($1, $2, $3, $4, CASE WHEN $3::text IS NOT NULL THEN now() END)
       ON CONFLICT (roj_id, viewer_id) DO UPDATE SET reaction = EXCLUDED.reaction, face_id = EXCLUDED.face_id, reacted_at = EXCLUDED.reacted_at`,
      [rojId, userId, emoji, faceId],
    );
  },
});

/** The faces taken on the spot that stand on a Roj, or only `viewerId`'s. */
export async function nowFacesOn(db: Executor, rojId: string, viewerId: string | null = null): Promise<FaceRow[]> {
  const res = await db.query<FaceRow>(
    `${FACE_SQL} JOIN roj_seen s ON s.face_id = f.id
      WHERE s.roj_id = $1 AND f.reaction = '${ROJ_NOW}' AND ($2::uuid IS NULL OR s.viewer_id = $2::uuid)`,
    [rojId, viewerId],
  );
  return res.rows;
}

/** Deletes faces whose pictures the caller has locked, and lets go of those. */
export async function dropFaces(db: Executor, faces: ReadonlyArray<Pick<FaceRow, 'id' | 'picture_key'>>, alsoKeys: readonly string[] = []): Promise<LetGo> {
  if (faces.length > 0) await db.query(`DELETE FROM roj_faces WHERE id = ANY($1::uuid[])`, [faces.map((f) => f.id)]);
  return letGoOfPictures(db, [...alsoKeys, ...faces.map((f) => f.picture_key)]);
}

export class RojFaces {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: FaceDeps,
  ) {}

  /** The reader's own kept faces, in the order the reactions stand; one moderation took down is not theirs to use. */
  async list(userId: string, publicUrl: PublicUrl): Promise<RojFace[]> {
    const res = await askOften<FaceRow>(this.pool, `${FACE_SQL} WHERE f.user_id = $1 AND f.reaction <> '${ROJ_NOW}'`, [userId]);
    const faces = res.rows.filter((f) => f.state !== 'removed');
    const url = await this.urls(faces, publicUrl);
    return ROJ_REACTIONS.flatMap((reaction) => faces.filter((f) => f.reaction === reaction).map((f) => toFace(f, url(f))));
  }

  /** Deletes a kept face; the reactions it stood behind are the emoji alone again. */
  async remove(userId: string, id: string): Promise<void> {
    const letGo = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, FACES_LOCK, userId);
      const found = await client.query<FaceRow>(`${FACE_SQL} WHERE f.id = $1 AND f.user_id = $2 AND f.reaction <> '${ROJ_NOW}'`, [id, userId]);
      const face = found.rows[0];
      if (!face || face.state === 'removed') throw new AppError('ROJ_FACE_NOT_FOUND', 404, 'no such face');
      await lockPictures(client, [face.picture_key]);
      return dropFaces(client, [face]);
    });
    await this.finish(letGo);
  }

  /** Everything that can refuse a reaction before it counts toward the day's ceiling. */
  async check<Mark extends MessageMark>(userId: string, spot: FaceSpot<Mark>, input: NewRojReaction<Mark>): Promise<void> {
    const { emoji, pictureKey, plain } = input;
    if (pictureKey === undefined ? emoji === ROJ_NOW : emoji === null || plain || !hasFace(emoji)) throw invalidRoj('pictures');
    if (emoji === null || pictureKey === undefined) return;
    // a new face is a picture shared, so the limits on sharing one hold
    await assertUnrestricted(this.pool, userId, 'post');
    await assertUnrestricted(this.pool, userId, 'media');
    const usable = await checkPostPictures(this.pool, userId, [pictureKey]);
    if (usable.ok) return;
    const standing = usable.code === 'MEDIA_IN_USE' ? await this.standing(this.pool, userId, spot, emoji) : undefined;
    if (standing?.picture_key !== pictureKey) throw pictureRefused(usable.code);
  }

  /**
   * Puts a person's reaction on a spot, swaps it, or takes it off, which is always theirs to do. A picture becomes the face
   * kept for that emoji, everywhere the last one stands, or with `now` this spot's alone. Without one the kept face is
   * used, unless the emoji is asked for `plain`. The same request sent twice is one reaction.
   */
  async react<Mark extends MessageMark>(userId: string, spot: FaceSpot<Mark>, input: NewRojReaction<Mark>, publicUrl: PublicUrl): Promise<RojReactionPut<Mark>> {
    const { emoji, pictureKey, plain } = input;
    const { face, letGo } = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, FACES_LOCK, userId);
      const standing = emoji === null ? undefined : await this.standing(client, userId, spot, emoji);
      const isNew = pictureKey !== undefined && standing?.picture_key !== pictureKey;
      const replaced = isNew && standing && emoji !== ROJ_NOW ? [standing.picture_key] : [];
      const over = (await spot.nowFaces(client, userId)).filter((f) => isNew || f.id !== standing?.id);
      await lockPictures(client, [...(isNew ? [pictureKey] : []), ...replaced, ...over.map((f) => f.picture_key)]);
      await spot.open(client, userId, emoji);

      const usable = standing && standing.state !== 'removed' && !plain ? standing.id : null;
      const faceId = isNew && emoji !== null ? await this.take(client, userId, emoji, pictureKey) : usable;
      await spot.put(client, userId, emoji, faceId);
      const letGo = await dropFaces(client, over, replaced);
      const face = faceId === null ? undefined : (await client.query<FaceRow>(`${FACE_SQL} WHERE f.id = $1`, [faceId])).rows[0];
      return { face, letGo };
    });
    await this.finish(letGo);
    const picture = face ? (await this.urls([face], publicUrl))(face) : null;
    return {
      reaction: emoji,
      reactionFace: picture,
      checking: face?.state === 'held',
      kept: face && pictureKey !== undefined && emoji !== ROJ_NOW ? toFace(face, picture) : null,
    };
  }

  /** The owner of a Roj takes somebody's reaction off it. */
  async takeOffRoj(ownerId: string, rojId: string, viewerId: string): Promise<void> {
    const own = await this.pool.query<{ reacted: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM roj_seen s WHERE s.roj_id = r.id AND s.viewer_id = $3 AND s.reaction IS NOT NULL) AS reacted
         FROM roj_items r WHERE r.id = $1 AND r.author_id = $2 AND NOT ${takenDownSql('r')}`,
      [rojId, ownerId, viewerId],
    );
    if (!own.rows[0]) throw rojGone();
    if (own.rows[0].reacted) await this.takeOff(rojSpot(rojId), viewerId);
  }

  /** Takes a person's reaction off a spot whose owner, asked by the caller, wants it gone. */
  async takeOff(spot: FaceSpot, userId: string): Promise<void> {
    const letGo = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, FACES_LOCK, userId);
      const over = await spot.nowFaces(client, userId);
      await lockPictures(client, over.map((f) => f.picture_key));
      await spot.put(client, userId, null, null);
      return dropFaces(client, over);
    });
    await this.finish(letGo);
  }

  /** The person's face for a reaction as it is now: the one kept for that emoji, or for `now` the one on this very spot. */
  private async standing<Mark extends MessageMark>(db: Executor, userId: string, spot: FaceSpot<Mark>, emoji: Mark): Promise<FaceRow | undefined> {
    if (emoji === ROJ_NOW) return (await spot.nowFaces(db, userId))[0];
    return (await db.query<FaceRow>(`${FACE_SQL} WHERE f.user_id = $1 AND f.reaction = $2`, [userId, emoji])).rows[0];
  }

  /** Claims an upload as the face for a reaction; the one kept before it stays the same face with a new picture. */
  private async take(client: pg.PoolClient, userId: string, emoji: MessageMark, pictureKey: string): Promise<string> {
    const claim = await claimPostPictures(client, userId, [pictureKey]);
    if (!claim.ok) throw pictureRefused(claim.code);
    const put = await client.query<{ id: string }>(
      `INSERT INTO roj_faces (user_id, reaction, picture_key) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, reaction) WHERE reaction <> '${ROJ_NOW}'
       DO UPDATE SET picture_key = EXCLUDED.picture_key, status = 'published', updated_at = now()
       RETURNING id`,
      [userId, emoji, pictureKey],
    );
    const id = put.rows[0]!.id;
    await attachPostContext(client, claim.pictures.filter((p) => p.held).map((p) => p.key), null, id);
    return id;
  }

  /** What shows each of the person's own faces; the private links of held ones come from one read. */
  private async urls(faces: readonly FaceRow[], publicUrl: PublicUrl): Promise<(face: FaceRow) => string | null> {
    const held = faces.filter((f) => f.state === 'held').map((f) => f.picture_key);
    const privately = held.length > 0 ? await this.deps.pictures.ownerLinks(held) : new Map<string, string>();
    return (f) => ownFaceUrl(f.picture_key, f.state, publicUrl, privately);
  }

  private finish(letGo: LetGo): Promise<void> {
    return finishPictures(this.pool, this.deps.storage(), letGo, this.deps.log);
  }
}

const toFace = (f: FaceRow, picture: string | null): RojFace => ({ id: f.id, reaction: f.reaction as RojReaction, picture, checking: f.state === 'held' });
