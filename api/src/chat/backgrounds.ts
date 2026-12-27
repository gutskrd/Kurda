import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  CHAT_BACKGROUNDS_MAX,
  CHAT_KINDS,
  canEditGroup,
  isReadyChatBackground,
  isRole,
  type ChatBackground,
  type ChatBackgroundLook,
  type ChatKind,
  type OwnChatBackground,
} from '@kurda/shared';
import { premiumUntilSql, resolveAvatarUrl } from '../cosmetics/access.js';
import { notBlockedSql } from '../friends/blocked.js';
import { lowerUuid } from '../http/ids.js';
import { lockPersonFor } from '../limits/limits.js';
import { claimPostPictures, pictureStateSql } from '../media/postMedia.js';
import type { MediaStorage } from '../media/storage.js';
import { attachPostContext, type PictureReviewService } from '../moderation/pictures-service.js';
import { requireUnrestricted } from '../moderation/restrictions.js';
import { inTransaction } from '../moderation/tx.js';
import { requireParental, requireSwitchOn } from '../parental/supervision.js';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { finishPictures, letGoOfPictures, lockPictures, pictureRefused, type LetGo } from '../roj/pictures.js';
import { areFriendsSql, notKnownAdultSql, requireBirthMonth } from '../users/age.js';

/**
 * The background of a chat (shared/src/chat-backgrounds.ts), one for everybody in it. Its reader gets it with the chat's
 * first page of messages; when it changes, an open chat is told so (`dm_background`, `group_background`) and asks here.
 *
 *   GET    /me/chat-backgrounds            the chats the caller has one on, the oldest first
 *   GET    /chat-backgrounds/:chat/:id     the background of a chat, or null
 *   PUT    /chat-backgrounds/:chat/:id     puts one there, for a member; on a fourth chat it is refused
 *   DELETE /chat-backgrounds/:chat/:id     takes it off
 *
 * Nothing is taken off when a membership ends, so what counts towards the three is what is on, whenever it was put there.
 * One whose chat is closed to whoever put it there, a group they left or a person who is gone, blocked or has blocked
 * them, is neither shown nor counted, and goes with the next one they put anywhere.
 *
 * A photo is checked as any upload is, and one waiting for a person reaches only who put it there. It passes only between
 * people known to be adults: anybody else in the chat sees the page without it, and nobody is told so.
 */

type PublicUrl = (key: string) => string | null;
type Executor = Pick<pg.Pool, 'query'>;

export interface ChatBackgroundDeps {
  pictures: Pick<PictureReviewService, 'ownerLinks'>;
  /** looked up when needed; null where no bucket is configured */
  storage: () => MediaStorage | null;
  /** whether somebody may write in a group now; throws when not (GroupChatService) */
  assertCanPost(groupId: string, userId: string): Promise<void>;
  /** tells the open chats, this person's other phones included */
  live: { user(userId: string, event: Record<string, unknown>): Promise<void>; group(groupId: string, event: Record<string, unknown>): Promise<void> };
  log?: { warn(obj: unknown, msg: string): void };
}

/** SQL: the other person of the pair in row `b`, seen from `me`. */
const otherSql = (me: string): string => `CASE WHEN b.user_lo = ${me} THEN b.user_hi ELSE b.user_lo END`;

/** SQL: whether the chat of row `b` is still open to whoever put the background there. */
const OPEN_SQL = `CASE WHEN b.group_id IS NOT NULL
  THEN EXISTS (SELECT 1 FROM group_members gm JOIN groups gg ON gg.id = gm.group_id WHERE gm.group_id = b.group_id AND gm.user_id = b.set_by AND gg.archived_at IS NULL)
  ELSE EXISTS (SELECT 1 FROM users o WHERE o.id = ${otherSql('b.set_by')} AND o.deleted_at IS NULL) AND ${notBlockedSql('b.user_lo', 'b.user_hi')} END`;

/** SQL: that row `b` is the background of the chat `reader` has with the person, or in the group, of `id`. */
const chatRowSql = (chat: ChatKind, reader = '$1::uuid', id = '$2::uuid'): string =>
  chat === 'person'
    ? `b.group_id IS NULL AND b.user_lo = LEAST(${reader}, ${id}) AND b.user_hi = GREATEST(${reader}, ${id})`
    : `b.group_id = ${id} AND EXISTS (SELECT 1 FROM group_members me WHERE me.group_id = b.group_id AND me.user_id = ${reader})`;

/** What is read of a chat's background, for `ChatBackgrounds.shown`. */
export interface ChatBackgroundRow {
  id: string; look: string; photo_key: string | null; state: string; set_by: string; name: string; role: string | null; adult: boolean;
}

/** SQL: a chat's background as one JSON value, or null, so that the page of messages can carry it without a read of its own. */
export const chatBackgroundSql = (chat: ChatKind, reader: string, id: string): string =>
  `(SELECT to_json(bg) FROM (
      SELECT b.id, b.look, b.photo_key, ${pictureStateSql('bm')} AS state, b.set_by, COALESCE(bs.display_name, bs.username) AS name,
             ${chat === 'group' ? `(SELECT gm.role FROM group_members gm WHERE gm.group_id = b.group_id AND gm.user_id = ${reader})` : 'NULL'} AS role,
             NOT ${notKnownAdultSql('br')} AS adult
        FROM chat_backgrounds b JOIN users bs ON bs.id = b.set_by JOIN users br ON br.id = ${reader} LEFT JOIN media_uploads bm ON bm.key = b.photo_key
       WHERE ${chatRowSql(chat, reader, id)} AND ${OPEN_SQL} AND ${notBlockedSql('b.set_by', reader)}
    ) bg)`;

const noChat = (): AppError => new AppError('NO_CHAT', 404, 'no such chat');
const isLook = (value: string): value is ChatBackgroundLook => value === 'photo' || isReadyChatBackground(value);

export class ChatBackgrounds {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: ChatBackgroundDeps,
  ) {}

  /** The background of a chat as one of the people in it sees it. */
  async of(readerId: string, chat: ChatKind, id: string, publicUrl: PublicUrl): Promise<ChatBackground | null> {
    const r = await this.pool.query<{ background: ChatBackgroundRow | null }>(`SELECT ${chatBackgroundSql(chat, '$1::uuid', '$2::uuid')} AS background`, [readerId, id]);
    return this.shown(r.rows[0]!.background, readerId, chat, publicUrl);
  }

  /** The same from a row that was read with something else; null as well when it is not for this person to see. */
  async shown(b: ChatBackgroundRow | null, readerId: string, chat: ChatKind, publicUrl: PublicUrl): Promise<ChatBackground | null> {
    if (!b || !isLook(b.look)) return null;
    const mine = b.set_by === readerId;
    const held = b.photo_key !== null && b.state === 'held';
    if (b.photo_key && !(mine ? b.state !== 'removed' : b.state === 'clear' && b.adult)) return null;
    const photo = !b.photo_key ? null : held ? ((await this.deps.pictures.ownerLinks([b.photo_key])).get(b.photo_key) ?? null) : publicUrl(b.photo_key);
    return {
      id: b.id,
      look: b.look,
      photo,
      checking: held,
      by: { id: b.set_by, name: b.name },
      mayTakeOff: mine || chat === 'person' || (b.role !== null && isRole(b.role) && canEditGroup(b.role)),
    };
  }

  /** The chats a person has a background on, the oldest first. */
  async own(userId: string, publicUrl: PublicUrl): Promise<OwnChatBackground[]> {
    const r = await this.pool.query<{
      group_id: string | null; other_id: string | null; look: string; name: string; photo_key: string | null; selected_avatar_key: string | null;
    }>(
      `SELECT b.group_id, u.id AS other_id, b.look, COALESCE(g.name, u.display_name, u.username) AS name,
              CASE WHEN g.id IS NULL THEN u.profile_photo_key ELSE g.photo_key END AS photo_key, u.selected_avatar_key
         FROM chat_backgrounds b
         LEFT JOIN groups g ON g.id = b.group_id
         LEFT JOIN users u ON b.group_id IS NULL AND u.id = ${otherSql('b.set_by')}
        WHERE b.set_by = $1 AND ${OPEN_SQL}
        ORDER BY b.created_at`,
      [userId],
    );
    return r.rows.flatMap((b) =>
      isLook(b.look)
        ? [{
            chat: b.group_id ? ('group' as const) : ('person' as const),
            id: (b.group_id ?? b.other_id)!,
            look: b.look,
            name: b.name,
            avatarUrl: b.group_id ? (b.photo_key ? publicUrl(b.photo_key) : null) : resolveAvatarUrl(b.photo_key, b.selected_avatar_key, publicUrl),
          }]
        : [],
    );
  }

  /** Puts a background on a chat, in the place of the one there. One at a time per person, so two phones cannot both take the third. */
  async put(userId: string, chat: ChatKind, id: string, look: ChatBackgroundLook, photoKey: string | null): Promise<void> {
    if (chat === 'group') await this.deps.assertCanPost(id, userId);
    const letGo = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, 'chat_backgrounds', userId);
      const seen = await client.query<{ member: boolean | null; adult: boolean; open: boolean }>(
        `SELECT ${premiumUntilSql('u')} > now() AS member, NOT ${notKnownAdultSql('u')} AS adult,
                ${chat === 'group' ? 'true' : `${areFriendsSql('u.id', '$2::uuid')} AND ${notBlockedSql('u.id', '$2::uuid')}`} AS open
           FROM users u WHERE u.id = $1 AND $2::uuid IS NOT NULL`,
        [userId, id],
      );
      const me = seen.rows[0];
      if (!me?.open) throw noChat();
      if (!me.member) throw new AppError('CHAT_BACKGROUND_PLUS', 403, 'chat backgrounds are for Hevalo+ members');
      if (photoKey && !me.adult) throw new AppError('CHAT_BACKGROUND_ADULTS', 403, 'a photo of one’s own is for adults');

      const there = await client.query<{ id: string; set_by: string; photo_key: string | null }>(`SELECT b.id, b.set_by, b.photo_key FROM chat_backgrounds b WHERE ${chatRowSql(chat)}`, [userId, id]);
      const closed = await client.query<{ id: string; photo_key: string | null }>(`SELECT b.id, b.photo_key FROM chat_backgrounds b WHERE b.set_by = $1 AND NOT ${OPEN_SQL}`, [userId]);
      const old = [...there.rows, ...closed.rows];
      const taken = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM chat_backgrounds WHERE set_by = $1 AND NOT (id = ANY($2::uuid[]))`, [userId, old.map((b) => b.id)]);
      if (taken.rows[0]!.n >= CHAT_BACKGROUNDS_MAX) throw new AppError('CHAT_BACKGROUND_FULL', 409, `only ${CHAT_BACKGROUNDS_MAX} chats can have a background of yours at once`);

      const oldKeys = [...new Set(old.flatMap((b) => (b.photo_key ? [b.photo_key] : [])))];
      await lockPictures(client, [...oldKeys, ...(photoKey ? [photoKey] : [])]);
      await client.query('DELETE FROM chat_backgrounds WHERE id = ANY($1::uuid[])', [old.map((b) => b.id)]);
      const claim = photoKey ? await claimPostPictures(client, userId, [photoKey]) : null;
      if (claim && !claim.ok) throw pictureRefused(claim.code);
      const put = await client.query<{ id: string }>(
        chat === 'group'
          ? `INSERT INTO chat_backgrounds (set_by, group_id, look, photo_key) VALUES ($1, $2, $3, $4)
             ON CONFLICT (group_id) WHERE group_id IS NOT NULL DO NOTHING RETURNING id`
          : `INSERT INTO chat_backgrounds (set_by, user_lo, user_hi, look, photo_key) VALUES ($1, LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid), $3, $4)
             ON CONFLICT (user_lo, user_hi) WHERE group_id IS NULL DO NOTHING RETURNING id`,
        [userId, id, look, photoKey],
      );
      // somebody else in the chat was a moment faster
      if (!put.rows[0]) throw new AppError('CHAT_BACKGROUND_CHANGED', 409, 'somebody just changed the background of this chat');
      if (claim) await attachPostContext(client, claim.pictures.filter((p) => p.held).map((p) => p.key), null, put.rows[0].id);
      return letGoOfPictures(client, oldKeys);
    });
    await this.settle(letGo, userId, chat, id);
  }

  /** Takes the background off a chat, when it is this person's to take off. One that is not there is off already. */
  async takeOff(userId: string, chat: ChatKind, id: string): Promise<void> {
    const letGo = await inTransaction(this.pool, async (client) => {
      const there = await client.query<{ id: string; set_by: string; photo_key: string | null; role: string | null }>(
        `SELECT b.id, b.set_by, b.photo_key, (SELECT gm.role FROM group_members gm WHERE gm.group_id = b.group_id AND gm.user_id = $1::uuid) AS role
           FROM chat_backgrounds b WHERE ${chatRowSql(chat)}`,
        [userId, id],
      );
      const b = there.rows[0];
      if (!b) return null;
      if (chat === 'group' && b.set_by !== userId && !(b.role && isRole(b.role) && canEditGroup(b.role))) {
        throw new AppError('NOT_GROUP_ADMIN', 403, 'only the owner and admins can take off somebody else’s background');
      }
      const keys = b.photo_key ? [b.photo_key] : [];
      await lockPictures(client, keys);
      await client.query('DELETE FROM chat_backgrounds WHERE id = $1', [b.id]);
      return letGoOfPictures(client, keys);
    });
    if (letGo) await this.settle(letGo, userId, chat, id);
  }

  private async settle(letGo: LetGo, userId: string, chat: ChatKind, id: string): Promise<void> {
    await finishPictures(this.pool, this.deps.storage(), letGo, this.deps.log);
    const told =
      chat === 'group'
        ? [this.deps.live.group(id, { type: 'group_background', groupId: id })]
        : [this.deps.live.user(id, { type: 'dm_background', with: userId }), this.deps.live.user(userId, { type: 'dm_background', with: id })];
    await Promise.all(told).catch((err: unknown) => this.deps.log?.warn({ err }, 'an open chat did not hear of its new background'));
  }
}

/**
 * Takes off the backgrounds whose chat is closed to whoever put them there, which nobody sees any more, so that a photo
 * does not stay behind (jobs/roj-jobs.ts).
 */
export async function deleteClosedBackgrounds(pool: pg.Pool, storage: MediaStorage | null, log?: ChatBackgroundDeps['log']): Promise<number> {
  const { gone, letGo } = await inTransaction(pool, async (client) => {
    const closed = await client.query<{ photo_key: string | null }>(`DELETE FROM chat_backgrounds b WHERE NOT ${OPEN_SQL} RETURNING b.photo_key`);
    return { gone: closed.rows.length, letGo: await letGoOfPictures(client, closed.rows.flatMap((b) => (b.photo_key ? [b.photo_key] : []))) };
  });
  await finishPictures(pool, storage, letGo, log);
  return gone;
}

/** For an account being erased: the backgrounds it put anywhere, and those of its chats of two. */
export async function eraseChatBackgrounds(db: Executor, userId: string): Promise<void> {
  await db.query('DELETE FROM chat_backgrounds WHERE set_by = $1 OR user_lo = $1 OR user_hi = $1', [userId]);
}

export function registerChatBackgroundRoutes(server: FastifyInstance, backgrounds: ChatBackgrounds): void {
  const app = zodRoutes(server);
  const params = z.object({ chat: z.enum(CHAT_KINDS), id: lowerUuid() });
  const publicUrl: PublicUrl = (key) => (app.storage ? app.storage.publicUrl(key) : null);
  const now = async (userId: string, { chat, id }: { chat: ChatKind; id: string }) => {
    const [background, own] = await Promise.all([backgrounds.of(userId, chat, id, publicUrl), backgrounds.own(userId, publicUrl)]);
    return { background, own };
  };

  app.get('/me/chat-backgrounds', { preHandler: [requireAccount, requireSwitchOn('chat')] }, async (req) => ({ own: await backgrounds.own(req.user!.id, publicUrl) }));

  app.get('/chat-backgrounds/:chat/:id', { schema: { params }, preHandler: [requireAccount, requireSwitchOn('chat')] }, async (req) => ({
    background: await backgrounds.of(req.user!.id, req.params.chat, req.params.id, publicUrl),
  }));

  app.put(
    '/chat-backgrounds/:chat/:id',
    {
      schema: {
        params,
        body: z.union([
          z.object({ look: z.string().refine(isReadyChatBackground) }),
          z.object({ look: z.literal('photo'), imageMediaId: z.string().trim().min(1).max(300) }),
        ]),
      },
      // everybody in the chat sees each change, but somebody choosing tries one after the other
      config: { rateLimit: { max: 120, windowMs: 10 * 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat'), requireParental('chat')],
    },
    async (req) => {
      const photo = 'imageMediaId' in req.body ? req.body.imageMediaId : null;
      await backgrounds.put(req.user!.id, req.params.chat, req.params.id, req.body.look as ChatBackgroundLook, photo);
      return now(req.user!.id, req.params);
    },
  );

  app.delete('/chat-backgrounds/:chat/:id', { schema: { params }, preHandler: requireAccount }, async (req) => {
    await backgrounds.takeOff(req.user!.id, req.params.chat, req.params.id);
    return now(req.user!.id, req.params);
  });
}
