import { createHash, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  CHAT_VOICE_GONE,
  CHAT_VOICE_KEPT_DAYS,
  CHAT_VOICE_MAX_BYTES,
  CHAT_VOICE_TYPES,
  CHAT_VOICES_PER_DAY,
  CHAT_VOICES_PER_DAY_NEW,
  chatVoiceExpired,
  cleanVoiceBars,
  LIMIT_REACHED,
  type ChatVoiceLink,
  type ChatVoiceType,
  type ChatVoiceUpload,
} from '@kurda/shared';
import type { AppConfig } from '../config/env.js';
import { canonicalPair } from '../friends/pair.js';
import { notBlockedSql } from '../friends/blocked.js';
import { CLEARED_BEFORE } from '../groups/chat-service.js';
import { secondsToUtcMidnight, takeDaily, type CounterRedis } from '../limits/counters.js';
import { checkAudio } from '../media/audioCheck.js';
import { NEW_ACCOUNT_DAYS, registerAudioParser } from '../media/audioMedia.js';
import { audioLimits, opLimitReached, wouldExceedStorage, type AudioLimits } from '../media/mediaLimits.js';
import { MediaUsageService } from '../media/mediaUsage.js';
import type { MediaStorage } from '../media/storage.js';
import { requireUnrestricted } from '../moderation/restrictions.js';
import { assertParentalAllowed, requireSwitchOn } from '../parental/supervision.js';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireBirthMonth } from '../users/age.js';
import { lowerUuid } from '../http/ids.js';
import { faceToSql, messageGone } from './reactions.js';

/**
 * Voice messages (shared chat-voice.ts), in direct chats and groups. The phone puts its recording straight into private storage
 * with a link signed for exactly that file, so its bytes never pass through the server on their way in; sending the message reads
 * them back once, checks them as every recording is checked (media/audioCheck.ts), and only then is there a message. A recording is
 * played through a link that lasts a few minutes, asked for by somebody the message is shown to. Nobody at Hevalo listens to one
 * unless it is reported, which also keeps its file.
 *
 * Files are swept `CHAT_VOICE_KEPT_DAYS` after they were sent (media/voiceSweep.ts), a day after a recording that was never sent,
 * and as soon as a message is taken back (`release_voice_file`, a trigger on both chat tables).
 */

export const CHAT_VOICE_KIND = 'chat-voice';

/** How long the link to put a recording at works, and the one to listen with. */
const UPLOAD_LINK_SECONDS = 300;
const LISTEN_LINK_SECONDS = 900;

/** A checked recording, as a message is stored with it. */
export interface SentVoice {
  key: string;
  ms: number;
  bars: string;
}

export interface ChatVoicesDeps {
  storage: () => MediaStorage | null;
  usage: Pick<MediaUsageService, 'totalStoredBytes' | 'classCount' | 'recordOps'>;
  limits: AudioLimits;
  redis?: () => CounterRedis | null | undefined;
  log?: { warn: (obj: unknown, msg?: string) => void };
}

const voiceKey = (id: string): string => `${CHAT_VOICE_KIND}/${id}`;
const voiceGone = (): AppError => new AppError(CHAT_VOICE_GONE, 410, `voice messages can be listened to for ${CHAT_VOICE_KEPT_DAYS} days; ask for it to be sent again`);

interface VoiceMessageRow {
  voice_key: string | null;
  created_at: Date;
  moderated_at: Date | null;
  heard: boolean;
}

export class ChatVoices {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: ChatVoicesDeps,
  ) {}

  private get storage(): MediaStorage {
    const storage = this.deps.storage();
    if (!storage) throw new AppError('MEDIA_UNAVAILABLE', 503, 'media storage is not configured');
    return storage;
  }

  /** Makes room for a recording about to be sent, and says where its bytes go. */
  async start(userId: string, file: { type: ChatVoiceType; bytes: number; bars: string | null }): Promise<ChatVoiceUpload> {
    const { usage, limits, log } = this.deps;
    const storage = this.storage;
    await assertParentalAllowed(this.pool, userId, 'chat');
    if (opLimitReached(await usage.classCount('A'), limits.classALimit)) {
      throw new AppError('MEDIA_OP_LIMIT_REACHED', 503, 'media operation limit reached; try later');
    }
    if (wouldExceedStorage(await usage.totalStoredBytes(), file.bytes, limits.storageLimitBytes)) {
      throw new AppError('MEDIA_STORAGE_LIMIT_REACHED', 507, 'storage limit reached; new uploads are paused');
    }
    const young = await this.pool.query<{ young: boolean }>(`SELECT created_at > now() - make_interval(days => $2) AS young FROM users WHERE id = $1`, [userId, NEW_ACCOUNT_DAYS]);
    const max = young.rows[0]?.young === false ? CHAT_VOICES_PER_DAY : CHAT_VOICES_PER_DAY_NEW;
    if (!(await takeDaily(this.deps.redis?.(), CHAT_VOICE_KIND, userId, max, log))) {
      throw new AppError(LIMIT_REACHED, 429, 'too many voice messages today; try again tomorrow', { limit: 'voices_per_day', max, retryAfterSec: secondsToUtcMidnight() });
    }

    const id = randomUUID();
    const key = voiceKey(id);
    await this.pool.query(
      `INSERT INTO media_uploads (key, private_key, content_type, content_length, kind, uploader_id, sound_bars) VALUES ($1, $1, $2, $3, $4, $5, $6)`,
      [key, file.type, file.bytes, CHAT_VOICE_KIND, userId, file.bars],
    );
    await usage.recordOps('A');
    return { id, upload: await storage.createPrivateUploadUrl(key, { contentType: file.type, bytes: file.bytes, expiresInSeconds: UPLOAD_LINK_SECONDS }) };
  }

  /** The recording's bytes by way of the server, for a phone whose network does not reach storage itself. */
  async receive(userId: string, id: string, bytes: Buffer): Promise<void> {
    const waiting = await this.pool.query<{ content_type: string }>(
      `SELECT content_type FROM media_uploads WHERE key = $1 AND uploader_id = $2 AND kind = $3 AND confirmed_at IS NULL AND sound_ms IS NULL`,
      [voiceKey(id), userId, CHAT_VOICE_KIND],
    );
    if (!waiting.rows[0]) throw new AppError('VOICE_NOT_FOUND', 404, 'no such recording is waiting');
    if (bytes.length === 0 || bytes.length > CHAT_VOICE_MAX_BYTES) throw new AppError('UPLOAD_TOO_LARGE', 413, `a voice message can be up to ${CHAT_VOICE_MAX_BYTES} bytes`);
    await this.storage.putEvidence(voiceKey(id), bytes, waiting.rows[0].content_type);
  }

  /**
   * One of the sender's own recordings, ready for a message: read back from storage and checked. The checked bytes replace
   * what was put there when they differ, so nothing rides along with the sound.
   */
  async take(userId: string, id: string): Promise<SentVoice> {
    const key = voiceKey(id);
    const found = await this.pool.query<{ confirmed: boolean; sound_ms: number | null; sound_bars: string | null }>(
      `SELECT confirmed_at IS NOT NULL AS confirmed, sound_ms, sound_bars FROM media_uploads WHERE key = $1 AND uploader_id = $2 AND kind = $3`,
      [key, userId, CHAT_VOICE_KIND],
    );
    const row = found.rows[0];
    if (!row) throw new AppError('VOICE_NOT_FOUND', 404, 'no such recording is waiting');
    if (row.confirmed) throw new AppError('VOICE_SENT', 409, 'this recording was already sent');
    const bars = row.sound_bars ?? '';
    if (row.sound_ms !== null) return { key, ms: row.sound_ms, bars };

    const raw = await this.storage.readEvidence(key);
    if (!raw) throw new AppError('VOICE_NOT_ARRIVED', 409, 'the recording has not arrived yet; send it again');
    if (raw.length > CHAT_VOICE_MAX_BYTES) throw new AppError('UPLOAD_TOO_LARGE', 413, `a voice message can be up to ${CHAT_VOICE_MAX_BYTES} bytes`);
    const sound = checkAudio(raw, { allowedTypes: new Set<string>(CHAT_VOICE_TYPES), maxSeconds: this.deps.limits.maxSeconds });
    if (!sound.ok) {
      this.deps.log?.warn({ userId, reason: sound.reason, bytes: raw.length }, 'voice message rejected');
      throw sound.reason === 'too-long'
        ? new AppError('AUDIO_TOO_LONG', 422, `a recording can be up to ${this.deps.limits.maxSeconds} seconds long`)
        : new AppError('INVALID_AUDIO', 422, 'the recording could not be read');
    }
    const hash = createHash('sha256').update(sound.bytes).digest('hex');
    const takenDown = await this.pool.query(`SELECT 1 FROM media_uploads WHERE content_sha256 = $1 AND (scan_status = 'blocked' OR quarantine_state IS NOT NULL) LIMIT 1`, [hash]);
    if (takenDown.rowCount) throw new AppError('MEDIA_REJECTED', 422, 'this file was removed by moderation');
    if (!sound.bytes.equals(raw)) await this.storage.putEvidence(key, sound.bytes, sound.type);
    const ms = Math.round(sound.durationMs);
    await this.pool.query(
      `UPDATE media_uploads SET sound_ms = $2, content_type = $3, content_length = $4, content_sha256 = $5, scan_status = 'cleared' WHERE key = $1`,
      [key, ms, sound.type, sound.bytes.length, hash],
    );
    return { key, ms, bars };
  }

  /** The link one side of a direct chat listens to a message with. */
  async directLink(userId: string, other: string, messageId: string): Promise<ChatVoiceLink> {
    const { lo, hi } = canonicalPair(userId, other);
    const r = await this.pool.query<VoiceMessageRow>(
      `SELECT m.voice_key, m.created_at, m.moderated_at, true AS heard FROM dm_messages m
        WHERE m.id = $1 AND m.user_lo = $2 AND m.user_hi = $3 AND m.kind = 'voice' AND m.deleted_at IS NULL AND ${notBlockedSql('$4::uuid', '$5::uuid')}`,
      [messageId, lo, hi, userId, other],
    );
    return this.link(r.rows[0]);
  }

  /** The same for a member of a group: what their chat shows, and from a sender whose voice they may hear (chat/reactions.ts `faceToSql`). */
  async groupLink(userId: string, groupId: string, messageId: string): Promise<ChatVoiceLink> {
    const r = await this.pool.query<VoiceMessageRow>(
      `SELECT m.voice_key, m.created_at, m.moderated_at, ${faceToSql('u', '$3::uuid')} AS heard
         FROM group_messages m JOIN groups g ON g.id = m.group_id JOIN group_members me ON me.group_id = m.group_id AND me.user_id = $3
         JOIN users u ON u.id = m.sender_id
        WHERE m.id = $1 AND m.group_id = $2 AND m.kind = 'voice' AND m.deleted_at IS NULL AND m.created_at > ${CLEARED_BEFORE}
          AND ${notBlockedSql('m.sender_id', '$3::uuid')}`,
      [messageId, groupId, userId],
    );
    return this.link(r.rows[0]);
  }

  private async link(message: VoiceMessageRow | undefined): Promise<ChatVoiceLink> {
    if (!message || !message.voice_key || message.moderated_at) throw messageGone();
    if (!message.heard) throw new AppError('VOICE_CLOSED', 403, 'you can hear the voices of your friends');
    if (chatVoiceExpired(message.created_at)) throw voiceGone();
    const file = await this.pool.query(`SELECT 1 FROM media_uploads WHERE key = $1 AND confirmed_at IS NOT NULL AND quarantine_state IS NULL`, [message.voice_key]);
    if (!file.rowCount) throw voiceGone();
    return { url: await this.storage.createVoiceUrl(message.voice_key, LISTEN_LINK_SECONDS) };
  }
}

export function registerChatVoiceRoutes(server: FastifyInstance, config: AppConfig): ChatVoices {
  const app = zodRoutes(server);
  const limits = audioLimits(config);
  const voices = new ChatVoices(app.db, {
    storage: () => (app.hasDecorator('storage') ? (app.storage ?? null) : null),
    // everybody's files are added up at most once a minute, since a busy evening starts many recordings a second
    usage: new MediaUsageService(app.db, app.redis ?? null, undefined, 60_000),
    limits,
    redis: () => (app.hasDecorator('redis') ? app.redis : undefined),
    log: app.log,
  });
  registerAudioParser(app, limits.maxUploadBytes);

  /** A place for a recording the caller is about to send. */
  app.post(
    '/chat/voices',
    {
      schema: {
        body: z.object({
          type: z.enum(CHAT_VOICE_TYPES),
          bytes: z.number().int().min(1).max(CHAT_VOICE_MAX_BYTES),
          bars: z.string().max(100).transform(cleanVoiceBars),
        }),
      },
      config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat'), requireUnrestricted('media')],
    },
    async (req, reply): Promise<ChatVoiceUpload> => {
      const started = await voices.start(req.user!.id, req.body);
      reply.code(201);
      return started;
    },
  );

  /** The recording itself, when putting it into storage directly did not work. */
  server.put<{ Params: { id: string } }>(
    '/chat/voices/:id',
    {
      config: { rawBody: true, skipValidation: true, rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('chat'), requireUnrestricted('media')],
    },
    async (req, reply) => {
      const id = lowerUuid().safeParse(req.params.id);
      if (!id.success) throw new AppError('VOICE_NOT_FOUND', 404, 'no such recording is waiting');
      if (!Buffer.isBuffer(req.body)) return reply.code(415).send({ code: 'INVALID_AUDIO', message: 'send raw audio bytes with an audio/* content-type' });
      await voices.receive(req.user!.id, id.data, req.body);
      return { ok: true };
    },
  );

  const listening = { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } };
  app.get(
    '/chat/:userId/messages/:messageId/voice',
    { schema: { params: z.object({ userId: lowerUuid(), messageId: lowerUuid() }) }, config: listening, preHandler: [requireAccount, requireSwitchOn('chat')] },
    async (req) => voices.directLink(req.user!.id, req.params.userId, req.params.messageId),
  );
  app.get(
    '/groups/:id/chat/:messageId/voice',
    { schema: { params: z.object({ id: lowerUuid(), messageId: lowerUuid() }) }, config: listening, preHandler: [requireAccount, requireSwitchOn('chat')] },
    async (req) => voices.groupLink(req.user!.id, req.params.id, req.params.messageId),
  );
  return voices;
}
