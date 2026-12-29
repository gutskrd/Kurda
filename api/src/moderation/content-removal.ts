import { isOwnSticker, MODERATED_MESSAGE_BODY, ownStickerId, type ReportTargetType } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { flagTarget, parseTargetRef, type CaseSourceRow } from './sources.js';
import { drawingWaitsSql, pictureStateSql, postVoicesSql, postsSpokenOnSql, voiceWaitsSql } from '../media/postMedia.js';
import { releasePicture } from './picture-release.js';
import { claimFromTakedown } from './takedown.js';
import type { Executor } from './tx.js';
import { picturesDecided } from '../joint/pictures.js';
import { takeOutPart } from '../joint/boards.js';
import { tellSharedAfter } from '../social/friend-news.js';
import { tellMentionedAfter } from '../social/mentions.js';

/**
 * Removing reported content, and putting it back. A removal hides content everywhere the way an author's delete does (a
 * post or picture becomes `removed`, a comment a tombstone, a chat message "Removed by Hevalo" for both people) and
 * records exactly what it changed on the case, so an overturning appeal can restore it. The report's snapshot keeps the
 * original either way.
 *
 * A removed post takes its own copies of its pictures off the public bucket too (`withdrawn`, moved private by the
 * caller and kept for the appeal window), but that is no verdict on the pictures: a meme under a hateful caption stays
 * postable by others. Only a removal about the picture itself (a picture case, a reported profile or group photo, the
 * CSAM action) blocks its bytes on every kind (`removeMedia`). Putting a picture back makes it public again
 * (picture-release.ts), rather than restoring whatever hold it was under.
 *
 * Content a ban's takedown is holding (takedown.ts) is taken over by the removal with the state it had before the ban,
 * so lifting the ban does not bring back what a case removed, and overturning the case does.
 */

/** What a removal changed: enough to undo it. Stored on the case as `removed_content`. */
export type RemovalRecord =
  /**
   * `withdrawn`: the post's own picture copies, off the public bucket with it; `media`: pictures blocked with it, as an
   * earlier version did. Absent from removals recorded before either.
   */
  | {
      type: 'library_post' | 'image_post' | 'roj';
      id: string;
      previousStatus: string;
      withdrawn?: Array<{ key: string; previousScanStatus: string }>;
      media?: MediaRemoval[];
    }
  | {
      type: 'library_comment' | 'image_comment';
      id: string;
      postId: string;
      previousStatus: string;
      previousBody: string | null;
      previousAudio: string | null;
      previousSticker?: string | null;
      madeSticker?: MadeStickerRemoval;
    }
  | { type: 'dm_message' | 'group_message'; id: string; previousBody: string | null; kind: string; madeSticker?: MadeStickerRemoval }
  /** a letter between pen pals: taken down for both, its words kept for the case and for an appeal */
  | { type: 'letter'; id: string; previousStatus: string }
  /** what one person had on an open board, taken off it with them; the others went on without it, so it is never put back */
  | { type: 'joint_part'; id: string }
  | MediaRemoval
  /**
   * The CSAM action: the reported content and every copy of its media at once. Never restored by an appeal, since the
   * originals have left the public bucket; undoing it is a deliberate manual act.
   */
  | { type: 'csam'; parts: RemovalRecord[] };

/** A sticker of its sender's own that was all a comment or message held, taken from everywhere with it. */
interface MadeStickerRemoval {
  id: string;
  withdrawn: Array<{ key: string; previousScanStatus: string }>;
}

/** A file hidden wherever it is used: blocked, its pictures removed, the profile photos it was taken off. */
export interface MediaRemoval {
  type: 'media';
  key: string;
  previousScanStatus: string | null;
  /** the picture posts (`image_posts`) it was the picture of */
  posts: Array<{ id: string; previousStatus: string }>;
  /**
   * The written posts it took down with it (`library_post_media`): those with no other picture left, and those it was
   * the drawing of (`drawing_key`). A slideshow that keeps others is not here; the picture only drops out of it. Absent
   * from removals recorded before written posts had pictures.
   */
  libraryPosts?: Array<{ id: string; previousStatus: string }>;
  /** The Roj it was a picture of, taken down whole: neither half of a Rûbirû is one alone. Absent from older removals. */
  rojs?: Array<{ id: string; previousStatus: string }>;
  /** the other picture of those Roj, off the public bucket with them and no verdict on it */
  withdrawn?: Array<{ key: string; previousScanStatus: string }>;
  profilePhotoOf: string[];
  /**
   * The same bytes stored under other keys (`media_uploads.content_sha256`), blocked with it; their posts are among
   * `posts` and `libraryPosts`. Absent from older removals.
   */
  copies?: Array<{ key: string; previousScanStatus: string }>;
  /** whose new profile photo, waiting for a person, it was; and the groups whose picture it was, live or waiting */
  pendingProfilePhotoOf?: string[];
  groupPhotoOf?: Array<{ id: string; setBy: string | null }>;
  pendingGroupPhotoOf?: Array<{ id: string; setBy: string | null }>;
  /** the letters whose drawing it was, held until it was checked */
  letters?: Array<{ id: string; previousStatus: string }>;
}

/** Every key a removal blocked: the file's own and its copies'. */
export function removedKeys(rec: MediaRemoval): string[] {
  return [rec.key, ...(rec.copies ?? []).map((c) => c.key)];
}

/** Every picture a removal took down, however it is nested (a post's pictures, the parts of the CSAM action). */
export function mediaRemovals(rec: RemovalRecord | null | undefined): MediaRemoval[] {
  if (!rec) return [];
  switch (rec.type) {
    case 'media':
      return [rec];
    case 'library_post':
    case 'image_post':
    case 'roj':
      return rec.media ?? [];
    case 'csam':
      return rec.parts.flatMap(mediaRemovals);
    default:
      return [];
  }
}

/** The content a case is about, when it is content at all. */
export async function removableTarget(
  db: Executor,
  c: CaseSourceRow,
): Promise<{ type: ReportTargetType | 'media'; id: string } | null> {
  switch (c.source) {
    case 'report':
    case 'copyright': {
      if (!c.target_type || !c.target_id) return null;
      // A reported person, group, face to react with or background of a chat is removed as the picture it was reported with (the report's
      // snapshot), a removal about the picture itself. A copyright notice about a profile has no picture to take down.
      if (c.source === 'report' && ['user', 'group', 'roj_face', 'chat_background'].includes(c.target_type)) {
        const keys = (c.evidence as { mediaKeys?: unknown }).mediaKeys;
        const key = Array.isArray(keys) && typeof keys[0] === 'string' ? keys[0] : null;
        return key ? { type: 'media', id: key } : null;
      }
      return ['user', 'group', 'game_player', 'roj_face', 'chat_background'].includes(c.target_type) ? null : { type: c.target_type, id: c.target_id };
    }
    case 'library_report':
    case 'image_report': {
      const t = parseTargetRef(c.source_ref);
      return t ? { type: t.type as ReportTargetType, id: t.id } : null;
    }
    case 'chat_report': {
      const r = await db.query<{ message_type: string; message_id: string }>(
        `SELECT message_type, message_id FROM chat_reports WHERE id = $1::uuid`,
        [c.source_ref],
      );
      const row = r.rows[0];
      if (!row) return null;
      return { type: row.message_type === 'dm' ? 'dm_message' : 'group_message', id: row.message_id };
    }
    case 'text_flag': {
      const r = await db.query<{ surface: string; content_type: string; content_ref: string | null }>(
        `SELECT surface, content_type, content_ref FROM moderation_flags WHERE id = $1::uuid`,
        [c.source_ref],
      );
      const f = r.rows[0];
      if (!f?.content_ref) return null;
      const type = flagTarget(f.surface, f.content_type);
      return type ? { type, id: f.content_ref } : null;
    }
    case 'image_flag': {
      const r = await db.query<{ media_key: string }>(`SELECT media_key FROM image_scans WHERE id = $1::uuid`, [c.source_ref]);
      return r.rows[0] ? { type: 'media', id: r.rows[0].media_key } : null;
    }
    default:
      return null;
  }
}

/** Hide the content and say what changed. Throws NOTHING_TO_REMOVE when the case is not about content. */
export async function removeContent(db: Executor, c: CaseSourceRow, adminId: string): Promise<RemovalRecord> {
  const target = await removableTarget(db, c);
  if (!target) throw new AppError('NOTHING_TO_REMOVE', 422, 'this case is not about a piece of content');
  switch (target.type) {
    case 'library_post':
    case 'image_post':
    case 'roj': {
      const table = POST_TABLES[target.type];
      const r = await db.query<{ status: string }>(`SELECT status FROM ${table} WHERE id = $1::uuid FOR UPDATE`, [target.id]);
      const held = await claimFromTakedown(db, target.type, target.id);
      const previousStatus = typeof held?.status === 'string' ? held.status : (r.rows[0]?.status ?? 'removed');
      await db.query(`UPDATE ${table} SET status = 'removed', updated_at = now() WHERE id = $1::uuid`, [target.id]);
      const withdrawn = await withdrawPictures(db, await picturesOfPost(db, target.type, target.id));
      return { type: target.type, id: target.id, previousStatus, ...(withdrawn.length > 0 ? { withdrawn } : {}) };
    }
    case 'library_comment':
    case 'image_comment': {
      const table = target.type === 'library_comment' ? 'library_comments' : 'image_comments';
      const posts = target.type === 'library_comment' ? 'library_posts' : 'image_posts';
      const audioCol = target.type === 'library_comment' ? 'audio_media_id' : 'NULL::text';
      const r = await db.query<{ status: string; body: string | null; audio: string | null; sticker: string | null; post_id: string }>(
        `SELECT status, body, ${audioCol} AS audio, sticker, post_id FROM ${table} WHERE id = $1::uuid FOR UPDATE`,
        [target.id],
      );
      const row = r.rows[0];
      if (!row) throw new AppError('NOTHING_TO_REMOVE', 422, 'that comment no longer exists');
      const held = await claimFromTakedown(db, target.type, target.id);
      if (held) {
        // already a tombstone, and already counted out of its post, by a ban's takedown
        return {
          type: target.type,
          id: target.id,
          postId: row.post_id,
          previousStatus: 'visible',
          previousBody: typeof held.body === 'string' ? held.body : null,
          previousAudio: typeof held.audio === 'string' ? held.audio : null,
          previousSticker: typeof held.sticker === 'string' ? held.sticker : null,
        };
      }
      if (row.status === 'visible') {
        const clearAudio = target.type === 'library_comment' ? ', audio_media_id = NULL' : '';
        await db.query(`UPDATE ${table} SET status = 'removed', body = NULL${clearAudio}, sticker = NULL, updated_at = now() WHERE id = $1::uuid`, [target.id]);
        await db.query(`UPDATE ${posts} SET comment_count = GREATEST(0, comment_count - 1) WHERE id = $1`, [row.post_id]);
      }
      const madeSticker = await takeMadeSticker(db, row.sticker);
      return {
        type: target.type,
        id: target.id,
        postId: row.post_id,
        previousStatus: row.status,
        previousBody: row.body,
        previousAudio: row.audio,
        previousSticker: row.sticker,
        ...(madeSticker ? { madeSticker } : {}),
      };
    }
    case 'dm_message':
    case 'group_message': {
      const table = target.type === 'dm_message' ? 'dm_messages' : 'group_messages';
      const r = await db.query<{ body: string | null; kind: string; sticker: string | null; moderated_at: Date | null }>(
        `SELECT body, kind, sticker, moderated_at FROM ${table} WHERE id = $1::uuid FOR UPDATE`,
        [target.id],
      );
      const row = r.rows[0];
      // a message erased with its sender's account is already gone; the snapshot has it
      if (!row) return { type: target.type, id: target.id, previousBody: null, kind: 'text' };
      const held = await claimFromTakedown(db, target.type, target.id);
      if (held) return { type: target.type, id: target.id, previousBody: typeof held.body === 'string' ? held.body : null, kind: row.kind };
      if (row.moderated_at === null) {
        // the words stand in the place of a sticker or a voice message; a gift or game card has none to hide, so it is marked, not rewritten
        await db.query(
          `UPDATE ${table} SET moderated_at = now(), moderated_by = $2,
                  body = CASE WHEN kind IN ('text', 'voice', 'sticker') THEN $3 ELSE body END
            WHERE id = $1::uuid`,
          [target.id, adminId, MODERATED_MESSAGE_BODY],
        );
      }
      const madeSticker = await takeMadeSticker(db, row.sticker);
      return { type: target.type, id: target.id, previousBody: row.moderated_at === null ? row.body : null, kind: row.kind, ...(madeSticker ? { madeSticker } : {}) };
    }
    case 'letter': {
      const r = await db.query<{ status: string }>(`SELECT status FROM letters WHERE id = $1::uuid FOR UPDATE`, [target.id]);
      const held = await claimFromTakedown(db, 'letter', target.id);
      // a letter erased with its writer's account is already gone; the snapshot has it
      const previousStatus = typeof held?.status === 'string' ? held.status : (r.rows[0]?.status ?? 'removed');
      await db.query(`UPDATE letters SET status = 'removed' WHERE id = $1::uuid AND status <> 'removed'`, [target.id]);
      return { type: 'letter', id: target.id, previousStatus };
    }
    case 'joint_part':
      await takeOutPart(db, target.id);
      return { type: 'joint_part', id: target.id };
    case 'media':
      return removeMedia(db, target.id);
    default:
      throw new AppError('NOTHING_TO_REMOVE', 422, 'this case is not about a piece of content');
  }
}

async function takeMadeSticker(db: Executor, kind: string | null): Promise<MadeStickerRemoval | null> {
  if (!isOwnSticker(kind)) return null;
  const r = await db.query<{ id: string; picture_key: string }>(
    `UPDATE own_stickers SET status = 'removed', updated_at = now() WHERE id = $1::uuid AND status = 'published' RETURNING id, picture_key`,
    [ownStickerId(kind)],
  );
  const taken = r.rows[0];
  return taken ? { id: taken.id, withdrawn: await withdrawPictures(db, [taken.picture_key]) } : null;
}

async function restoreMadeSticker(db: Executor, taken: MadeStickerRemoval | undefined): Promise<void> {
  if (!taken) return;
  await db.query(`UPDATE own_stickers SET status = 'published', updated_at = now() WHERE id = $1::uuid AND status = 'removed'`, [taken.id]);
  await restoreWithdrawn(db, taken.withdrawn);
}

/**
 * A removed post's own copies of its pictures, off the public bucket with it (the caller moves them private:
 * picture-release.ts `runHoldMoves`). The bytes are not blocked anywhere else; a picture already blocked or refused is
 * left as it is. A public one that also kept a private copy as evidence is moved again, since the move is what deletes
 * the public object.
 */
async function withdrawPictures(db: Executor, keys: string[]): Promise<Array<{ key: string; previousScanStatus: string }>> {
  if (keys.length === 0) return [];
  const r = await db.query<{ key: string; previous: string }>(
    `UPDATE media_uploads m SET scan_status = 'withdrawn', withdrawn_at = now(), publish_state = NULL,
            private_key = CASE WHEN o.scan_status = 'cleared' THEN NULL ELSE m.private_key END
       FROM (SELECT key, scan_status FROM media_uploads WHERE key = ANY($1::text[]) AND scan_status IN ('cleared','held','gated')
              ORDER BY key FOR UPDATE) o
      WHERE m.key = o.key
      RETURNING m.key, o.scan_status AS previous`,
    [keys],
  );
  return r.rows.map((w) => ({ key: w.key, previousScanStatus: w.previous }));
}

/** Every picture a removal withdrew with its post or Roj, however it is nested. */
export function withdrawnKeys(rec: RemovalRecord | null | undefined): string[] {
  if (!rec) return [];
  if (rec.type === 'library_post' || rec.type === 'image_post' || rec.type === 'roj') return (rec.withdrawn ?? []).map((w) => w.key);
  if (rec.type === 'media') return (rec.withdrawn ?? []).map((w) => w.key);
  if ('madeSticker' in rec) return (rec.madeSticker?.withdrawn ?? []).map((w) => w.key);
  if (rec.type === 'csam') return rec.parts.flatMap(withdrawnKeys);
  return [];
}

/** Where each kind of post that is removed whole is kept. */
const POST_TABLES = { library_post: 'library_posts', image_post: 'image_posts', roj: 'roj_items' } as const;

/** The files of each kind: a picture post's picture, a written post's slideshow and the voices on it, the one or two of a Roj. */
const PICTURES_OF: Readonly<Record<keyof typeof POST_TABLES, string>> = {
  image_post: `SELECT image_media_id AS k FROM image_posts WHERE id = $1::uuid`,
  library_post: `SELECT k FROM (SELECT media_key AS k, position FROM library_post_media WHERE post_id = $1::uuid
                 UNION ALL SELECT s.key, 1000 FROM library_posts p, LATERAL ${postVoicesSql('p')} s WHERE p.id = $1::uuid) f ORDER BY position`,
  roj: `SELECT p.k FROM roj_items r, unnest(ARRAY[r.picture_key, r.face_key, r.video_key]) AS p(k) WHERE r.id = $1::uuid AND p.k IS NOT NULL`,
};

async function picturesOfPost(db: Executor, type: keyof typeof POST_TABLES, id: string): Promise<string[]> {
  const r = await db.query<{ k: string }>(PICTURES_OF[type], [id]);
  return r.rows.map((x) => x.k);
}

/**
 * Hide one file everywhere it is used. A key is usually a hash of the bytes, but post uploads include the owner and get
 * a new key on each repost, and each kind resizes a file its own way, so copies are matched by `content_sha256` and by
 * the hash of the file as it was sent (`source_sha256`) too. Every picture post using any copy is removed whole, and so
 * is a written post with no other picture left, or whose drawing or voice it is; a slideshow that keeps others only loses this
 * one, as what several people made keeps what the others put on it, and if it waited only for this one it goes up with the rest. The file comes off every profile and group it is the
 * photo of (live or waiting for a person; chat, comments and leaderboards draw avatars from there), a letter held for it
 * is not delivered, a Roj goes whole with its other picture withdrawn as a removed post's are, a face to react with stops
 * showing with its upload (roj/access.ts `faceStateSql`), and every copy is blocked from being served or accepted again.
 * The caller moves the bytes off the public bucket.
 */
export async function removeMedia(db: Executor, key: string): Promise<MediaRemoval> {
  const media = await db.query<{ scan_status: string }>(`SELECT scan_status FROM media_uploads WHERE key = $1 FOR UPDATE`, [key]);
  const copies = await db.query<{ key: string; scan_status: string }>(
    `SELECT c.key, c.scan_status
       FROM media_uploads m
       JOIN media_uploads c ON (c.content_sha256 = m.content_sha256 OR c.source_sha256 = m.source_sha256) AND c.key <> m.key
      WHERE m.key = $1
      ORDER BY c.key FOR UPDATE OF c`,
    [key],
  );
  const keys = [key, ...copies.rows.map((c) => c.key)];
  await db.query(`UPDATE media_uploads SET scan_status = 'blocked', publish_state = NULL WHERE key = ANY($1::text[])`, [keys]);
  const posts = await db.query<{ id: string; status: string }>(
    `SELECT id, status FROM image_posts WHERE image_media_id = ANY($1::text[]) AND status <> 'removed' FOR UPDATE`,
    [keys],
  );
  await db.query(
    `UPDATE image_posts SET status = 'removed', updated_at = now() WHERE image_media_id = ANY($1::text[]) AND status <> 'removed'`,
    [keys],
  );
  // The keys are blocked by now, so a post's other pictures decide what happens to it.
  const using = await db.query<{ id: string; status: string; keeps: boolean; waits: boolean }>(
    `SELECT p.id, p.status,
            EXISTS (SELECT 1 FROM library_post_media pm LEFT JOIN media_uploads m ON m.key = pm.media_key
                     WHERE pm.post_id = p.id AND ${pictureStateSql('m')} <> 'removed')
              -- what several people made keeps what else is on it
              OR EXISTS (SELECT 1 FROM joint_boards jb JOIN joint_things jt ON jt.board_id = jb.id WHERE jb.post_id = p.id AND NOT jt.gone AND jt.kind <> 'photo')
              OR (p.made_with IS NOT NULL AND EXISTS (SELECT 1 FROM ${postVoicesSql('p')} s JOIN media_uploads v ON v.key = s.key WHERE ${pictureStateSql('v')} <> 'removed')) AS keeps,
            (EXISTS (SELECT 1 FROM library_post_media pm LEFT JOIN media_uploads m ON m.key = pm.media_key
                      WHERE pm.post_id = p.id AND ${pictureStateSql('m')} = 'held') OR ${drawingWaitsSql('p')} OR ${voiceWaitsSql('p')}) AS waits
       FROM library_posts p
      WHERE p.status <> 'removed'
        AND (p.id IN (SELECT m.post_id FROM library_post_media m WHERE m.media_key = ANY($1::text[])) OR p.id IN ${postsSpokenOnSql('$1')})
      ORDER BY p.id FOR UPDATE OF p`,
    [keys],
  );
  // A post drawn on shows its drawing from its strokes, so it is taken down whole with the drawing's picture; a spoken one with its voice.
  const drawn = await db.query<{ id: string; status: string }>(
    `SELECT id, status FROM library_posts WHERE (drawing_key = ANY($1::text[]) OR audio_media_id = ANY($1::text[])) AND status <> 'removed' ORDER BY id FOR UPDATE`,
    [keys],
  );
  const written = [...using.rows.filter((p) => !p.keeps), ...drawn.rows.filter((d) => !using.rows.some((p) => p.id === d.id))];
  if (written.length > 0) {
    await db.query(`UPDATE library_posts SET status = 'removed', updated_at = now() WHERE id = ANY($1::uuid[])`, [written.map((p) => p.id)]);
  }
  const ready = using.rows.filter((p) => p.keeps && !p.waits && p.status === 'held').map((p) => p.id);
  if (ready.length > 0) {
    await db.query(
      `UPDATE library_posts SET status = 'published', published_at = COALESCE(published_at, now()), updated_at = now() WHERE id = ANY($1::uuid[])`,
      [ready],
    );
    tellMentionedAfter(db, 'post', ready);
    tellSharedAfter(db, 'library', ready);
  }
  const rojs = await db.query<{ id: string; previous: string; picture_key: string | null; face_key: string | null; video_key: string | null }>(
    `UPDATE roj_items r SET status = 'removed', updated_at = now()
       FROM (SELECT id, status FROM roj_items
              WHERE (picture_key = ANY($1::text[]) OR face_key = ANY($1::text[]) OR video_key = ANY($1::text[])) AND status <> 'removed' ORDER BY id FOR UPDATE) o
      WHERE r.id = o.id
      RETURNING r.id, o.status AS previous, r.picture_key, r.face_key, r.video_key`,
    [keys],
  );
  const withdrawn = await withdrawPictures(
    db,
    rojs.rows.flatMap((r) => [r.picture_key, r.face_key, r.video_key]).filter((k): k is string => k !== null && !keys.includes(k)),
  );
  const photos = await db.query<{ id: string }>(
    `UPDATE users SET profile_photo_key = NULL WHERE profile_photo_key = ANY($1::text[]) RETURNING id`,
    [keys],
  );
  const pendingPhotos = await db.query<{ id: string }>(
    `UPDATE users SET pending_profile_photo_key = NULL WHERE pending_profile_photo_key = ANY($1::text[]) RETURNING id`,
    [keys],
  );
  const groups = await db.query<{ id: string; set_by: string | null }>(
    `UPDATE groups g SET photo_key = NULL
       FROM (SELECT id, photo_set_by FROM groups WHERE photo_key = ANY($1::text[]) FOR UPDATE) o
      WHERE g.id = o.id RETURNING g.id, o.photo_set_by AS set_by`,
    [keys],
  );
  const pendingGroups = await db.query<{ id: string; set_by: string | null }>(
    `UPDATE groups g SET pending_photo_key = NULL, pending_photo_set_by = NULL
       FROM (SELECT id, pending_photo_set_by FROM groups WHERE pending_photo_key = ANY($1::text[]) FOR UPDATE) o
      WHERE g.id = o.id RETURNING g.id, o.pending_photo_set_by AS set_by`,
    [keys],
  );
  await db.query(`DELETE FROM chat_backgrounds WHERE photo_key = ANY($1::text[])`, [keys]);
  await picturesDecided(db, keys, 'removed');
  const letters = await db.query<{ id: string }>(
    `UPDATE letters SET status = 'removed' WHERE drawing_key = ANY($1::text[]) AND status = 'held' RETURNING id`,
    [keys],
  );
  // A picture taken down is decided wherever else it waited for a person (a report's case taking it down while it waits
  // on the Picture checks page), so nobody approves it there afterwards. The deciding case itself is written by its caller.
  const waiting = await db.query<{ source_ref: string }>(
    `UPDATE moderation_cases SET status = 'actioned', resolution = 'actioned', resolved_at = now(), claimed_by = NULL, lease_until = NULL,
            resolution_note = COALESCE(resolution_note, 'taken down by another decision'), updated_at = now()
      WHERE source = 'image_flag' AND evidence->>'mediaKey' = ANY($1::text[])
        AND status IN ('open','in_review','escalated') AND resolution IS DISTINCT FROM 'csam'
      RETURNING source_ref`,
    [keys],
  );
  if (waiting.rows.length > 0) {
    await db.query(`UPDATE image_scans SET status = 'actioned', resolved_at = now() WHERE id::text = ANY($1::text[]) AND status = 'pending'`, [
      waiting.rows.map((w) => w.source_ref),
    ]);
  }
  return {
    type: 'media',
    key,
    previousScanStatus: media.rows[0]?.scan_status ?? null,
    posts: posts.rows.map((p) => ({ id: p.id, previousStatus: p.status })),
    libraryPosts: written.map((p) => ({ id: p.id, previousStatus: p.status })),
    rojs: rojs.rows.map((r) => ({ id: r.id, previousStatus: r.previous })),
    ...(withdrawn.length > 0 ? { withdrawn } : {}),
    profilePhotoOf: photos.rows.map((p) => p.id),
    copies: copies.rows.map((c) => ({ key: c.key, previousScanStatus: c.scan_status })),
    pendingProfilePhotoOf: pendingPhotos.rows.map((p) => p.id),
    groupPhotoOf: groups.rows.map((g) => ({ id: g.id, setBy: g.set_by })),
    pendingGroupPhotoOf: pendingGroups.rows.map((g) => ({ id: g.id, setBy: g.set_by })),
    letters: letters.rows.map((l) => ({ id: l.id, previousStatus: 'held' })),
  };
}

/**
 * The files a removal took down with the content: a picture post's image, a written post's pictures and voices, a Roj's
 * one or two pictures, a comment's voice.
 */
export async function mediaOfRemoval(db: Executor, rec: RemovalRecord): Promise<string[]> {
  switch (rec.type) {
    case 'image_post':
      return [...new Set([...(await picturesOfPost(db, rec.type, rec.id)), ...(rec.media ?? []).flatMap(removedKeys)])];
    // a Roj is deleted after its days, so the removal's own record names its pictures too
    case 'roj':
      return [...new Set([...(await picturesOfPost(db, rec.type, rec.id)), ...(rec.withdrawn ?? []).map((w) => w.key), ...(rec.media ?? []).flatMap(removedKeys)])];
    case 'library_post': {
      const r = await db.query<{ k: string | null }>(
        `SELECT m.media_key AS k FROM library_post_media m WHERE m.post_id = $1::uuid
         UNION ALL SELECT s.key FROM library_posts p, LATERAL ${postVoicesSql('p')} s WHERE p.id = $1::uuid`,
        [rec.id],
      );
      const keys = r.rows.map((x) => x.k).filter((k): k is string => k !== null);
      return [...new Set([...keys, ...(rec.media ?? []).flatMap(removedKeys)])];
    }
    case 'library_comment':
      return [...(rec.previousAudio ? [rec.previousAudio] : []), ...withdrawnKeys(rec)];
    case 'image_comment':
    case 'dm_message':
    case 'group_message':
      return withdrawnKeys(rec);
    case 'media':
      return removedKeys(rec);
    case 'csam':
      return (await Promise.all(rec.parts.map((p) => mediaOfRemoval(db, p)))).flat();
    default:
      return [];
  }
}

/** Pictures withdrawn with what was removed: one still waiting for a person waits again, any other is public again. */
async function restoreWithdrawn(db: Executor, withdrawn: ReadonlyArray<{ key: string; previousScanStatus: string }> = []): Promise<void> {
  for (const w of withdrawn) {
    if (w.previousScanStatus === 'held') {
      await db.query(`UPDATE media_uploads SET scan_status = 'held', withdrawn_at = NULL WHERE key = $1 AND scan_status = 'withdrawn'`, [w.key]);
    } else {
      const still = await db.query(`SELECT 1 FROM media_uploads WHERE key = $1 AND scan_status = 'withdrawn'`, [w.key]);
      if (still.rowCount) await releasePicture(db, w.key);
    }
  }
}

/**
 * Undo a removal after an overturned decision or a lifted removal. Only what the removal changed is restored, and only
 * where nobody changed it since (an author who deleted their post meanwhile keeps it deleted). A picture comes back
 * public, whatever hold it was under before, since a person has now looked at it; its bytes are copied back to the
 * public bucket after the commit (picture-release.ts `runPicturePublishing`).
 */
export async function restoreContent(db: Executor, rec: RemovalRecord): Promise<void> {
  switch (rec.type) {
    case 'library_post':
    case 'image_post':
    case 'roj': {
      const table = POST_TABLES[rec.type];
      if (rec.previousStatus !== 'removed') {
        await db.query(`UPDATE ${table} SET status = $2, updated_at = now() WHERE id = $1::uuid AND status = 'removed'`, [rec.id, rec.previousStatus]);
      }
      await restoreWithdrawn(db, rec.withdrawn);
      for (const media of rec.media ?? []) await restoreContent(db, media);
      return;
    }
    case 'library_comment':
    case 'image_comment': {
      await restoreMadeSticker(db, rec.madeSticker);
      if (rec.previousStatus !== 'visible') return;
      const table = rec.type === 'library_comment' ? 'library_comments' : 'image_comments';
      const posts = rec.type === 'library_comment' ? 'library_posts' : 'image_posts';
      const setAudio = rec.type === 'library_comment' ? ', audio_media_id = $4' : '';
      const params = [rec.id, rec.previousBody, rec.previousSticker ?? null, ...(rec.type === 'library_comment' ? [rec.previousAudio] : [])];
      const r = await db.query(
        `UPDATE ${table} SET status = 'visible', body = $2, sticker = $3${setAudio}, updated_at = now() WHERE id = $1::uuid AND status = 'removed'`,
        params,
      );
      if (r.rowCount) await db.query(`UPDATE ${posts} SET comment_count = comment_count + 1 WHERE id = $1`, [rec.postId]);
      return;
    }
    case 'letter': {
      if (rec.previousStatus === 'removed') return;
      // a bird taken down while it was out comes back home with its letter rather than out again: nobody is waiting for
      // it now, its writer may have sent another bird meanwhile, and they saw it go, so it has nothing to land
      if (rec.previousStatus === 'flying') {
        await db.query(`UPDATE letters SET status = 'recalled', recalled_at = now(), landed_at = now() WHERE id = $1::uuid AND status = 'removed'`, [rec.id]);
        return;
      }
      // a bird that had come home by itself before it was taken down came home long ago: given back, it is not news
      // that it is home, so it is not said to have just come back with a date weeks old
      if (rec.previousStatus === 'recalled') {
        await db.query(`UPDATE letters SET status = 'recalled', landed_at = COALESCE(landed_at, now()) WHERE id = $1::uuid AND status = 'removed'`, [rec.id]);
        return;
      }
      // a letter given back after the correspondence has moved on past it is no news: it is read and landed, so no bird
      // brings it to the window weeks later in the middle of letters already answered
      await db.query(
        `UPDATE letters l SET status = $2,
                read_at = CASE WHEN later.answered THEN COALESCE(l.read_at, now()) ELSE l.read_at END,
                landed_at = CASE WHEN later.answered THEN COALESCE(l.landed_at, now()) ELSE l.landed_at END
           FROM (SELECT EXISTS (
                   SELECT 1 FROM letters x JOIN letters r ON r.thread_id = x.thread_id AND r.sender_id = x.recipient_id
                    WHERE x.id = $1::uuid AND r.status IN ('delivered','removed') AND r.delivered_at > x.delivered_at) AS answered) later
          WHERE l.id = $1::uuid AND l.status = 'removed'`,
        [rec.id, rec.previousStatus],
      );
      return;
    }
    case 'dm_message':
    case 'group_message': {
      const table = rec.type === 'dm_message' ? 'dm_messages' : 'group_messages';
      await restoreMadeSticker(db, rec.madeSticker);
      await db.query(
        `UPDATE ${table} SET moderated_at = NULL, moderated_by = NULL,
                body = CASE WHEN kind = 'text' THEN COALESCE($2, body) WHEN kind IN ('voice', 'sticker') THEN NULL ELSE body END
          WHERE id = $1::uuid AND moderated_at IS NOT NULL`,
        [rec.id, rec.previousBody],
      );
      return;
    }
    case 'media': {
      // the posts, letters and photo places it was taken from, as they were: one statement for each kind, not one per row
      if (rec.posts.length > 0) {
        await db.query(
          `UPDATE image_posts t SET status = p.previous, updated_at = now()
             FROM unnest($1::uuid[], $2::text[]) AS p(id, previous)
            WHERE t.id = p.id AND t.status = 'removed' AND p.previous <> 'removed'`,
          [rec.posts.map((p) => p.id), rec.posts.map((p) => p.previousStatus)],
        );
      }
      const libraryPosts = rec.libraryPosts ?? [];
      if (libraryPosts.length > 0) {
        await db.query(
          `UPDATE library_posts t SET status = p.previous, updated_at = now()
             FROM unnest($1::uuid[], $2::text[]) AS p(id, previous)
            WHERE t.id = p.id AND t.status = 'removed' AND p.previous <> 'removed'`,
          [libraryPosts.map((p) => p.id), libraryPosts.map((p) => p.previousStatus)],
        );
      }
      const rojs = rec.rojs ?? [];
      if (rojs.length > 0) {
        await db.query(
          `UPDATE roj_items t SET status = p.previous, updated_at = now()
             FROM unnest($1::uuid[], $2::text[]) AS p(id, previous)
            WHERE t.id = p.id AND t.status = 'removed' AND p.previous <> 'removed'`,
          [rojs.map((r) => r.id), rojs.map((r) => r.previousStatus)],
        );
      }
      await restoreWithdrawn(db, rec.withdrawn);
      const letters = rec.letters ?? [];
      if (letters.length > 0) {
        await db.query(`UPDATE letters SET status = 'held' WHERE id = ANY($1::uuid[]) AND status = 'removed'`, [letters.map((l) => l.id)]);
      }
      if (rec.profilePhotoOf.length > 0) {
        await db.query(`UPDATE users SET profile_photo_key = $1 WHERE id = ANY($2::uuid[]) AND profile_photo_key IS NULL`, [rec.key, rec.profilePhotoOf]);
      }
      if ((rec.pendingProfilePhotoOf ?? []).length > 0) {
        await db.query(`UPDATE users SET pending_profile_photo_key = $1 WHERE id = ANY($2::uuid[]) AND pending_profile_photo_key IS NULL`, [
          rec.key,
          rec.pendingProfilePhotoOf,
        ]);
      }
      for (const g of rec.groupPhotoOf ?? []) {
        await db.query(`UPDATE groups SET photo_key = $2, photo_set_by = COALESCE($3, photo_set_by) WHERE id = $1 AND photo_key IS NULL`, [
          g.id,
          rec.key,
          g.setBy,
        ]);
      }
      for (const g of rec.pendingGroupPhotoOf ?? []) {
        await db.query(
          `UPDATE groups SET pending_photo_key = $2, pending_photo_set_by = $3 WHERE id = $1 AND pending_photo_key IS NULL AND archived_at IS NULL`,
          [g.id, rec.key, g.setBy],
        );
      }
      // then the picture itself is public again, which publishes whatever waited for it
      await releasePicture(db, rec.key, { copies: (rec.copies ?? []).map((c) => c.key) });
      return;
    }
    case 'csam':
      // never automatically: see the record's type
      return;
  }
}

