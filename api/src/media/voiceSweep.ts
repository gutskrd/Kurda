import type pg from 'pg';
import { CHAT_VOICE_KEPT_DAYS } from '@kurda/shared';
import { inTransaction } from '../moderation/tx.js';
import type { MediaStorage } from './storage.js';

/** Files deleted at once, as many as storage takes in one request, and how many such requests one sweep makes. */
const SWEEP_BATCH = 1000;
const SWEEP_BATCHES = 200;

/**
 * Deletes the files of voice messages past their days, of recordings never sent and of messages taken back, many at a time.
 * The rows go in the same transaction as the files, so files that could not be deleted are found again by the next sweep.
 */
export async function sweepChatVoices(pool: pg.Pool, storage: MediaStorage): Promise<number> {
  let swept = 0;
  for (let i = 0; i < SWEEP_BATCHES; i++) {
    const n = await inTransaction(pool, async (client) => {
      const due = await client.query<{ key: string }>(
        `DELETE FROM media_uploads WHERE key IN (
           SELECT key FROM media_uploads
            WHERE kind = 'chat-voice' AND NOT preserve_evidence
              AND (confirmed_at < now() - make_interval(days => $1) OR (confirmed_at IS NULL AND created_at < now() - interval '1 day'))
            LIMIT $2 FOR UPDATE SKIP LOCKED)
         RETURNING key`,
        [CHAT_VOICE_KEPT_DAYS, SWEEP_BATCH],
      );
      if (due.rows.length > 0) await storage.deletePrivate(due.rows.map((r) => r.key));
      return due.rows.length;
    });
    swept += n;
    if (n < SWEEP_BATCH) break;
  }
  return swept;
}
