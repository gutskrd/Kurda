import type pg from 'pg';
import { unseal } from '../security/at-rest.js';
import { ADDRESS_PURPOSE } from '../security/log.js';

/**
 * The account's own records for its data export: the phones it sends notifications to and what it asked for, its
 * security log, the reports it filed and the decisions on it with any review asked for, and the recordings made under
 * its name. What staff wrote for each other and who among staff acted is left out; it is the team's, not the person's.
 */

/** Security log entries an export holds, newest first. */
export const EXPORT_SECURITY_EVENTS_MAX = 5_000;
/** Characters of a push token an export shows: enough to tell phones apart, too few to send to one. */
export const PUSH_TOKEN_SHOWN = 8;

type Executor = Pick<pg.Pool, 'query'>;

/**
 * `secret` is the server secret the security log sealed addresses with (security/log.ts); an address is shown while
 * one is still kept, and left out without the secret.
 */
export async function exportAccount(db: Executor, userId: string, secret: string | null): Promise<Record<string, unknown>> {
  const q = async (sql: string, params: unknown[] = [userId]) => (await db.query(sql, params)).rows;
  const events = await db.query<{ ip_sealed: string | null } & Record<string, unknown>>(
    `SELECT occurred_at, kind, device, country, ip_sealed FROM security_events WHERE user_id = $1 ORDER BY occurred_at DESC LIMIT $2`,
    [userId, EXPORT_SECURITY_EVENTS_MAX + 1],
  );
  return {
    pushDevices: await q(
      `SELECT platform, left(token, $2) || '…' AS token_start, created_at, last_seen_at FROM device_tokens WHERE user_id = $1 ORDER BY created_at`,
      [userId, PUSH_TOKEN_SHOWN],
    ),
    notificationSettings: (await q(
      `SELECT streak, friends, games, events, marketing, progress, letters, quiet_start_min, quiet_end_min, updated_at
         FROM notification_prefs WHERE user_id = $1`,
    ))[0] ?? null,
    securityLog: {
      complete: events.rows.length <= EXPORT_SECURITY_EVENTS_MAX,
      events: events.rows.slice(0, EXPORT_SECURITY_EVENTS_MAX).map(({ ip_sealed, ...e }) => ({
        ...e,
        ip: ip_sealed && secret ? unseal(secret, ADDRESS_PURPOSE, ip_sealed) : null,
      })),
    },
    // What they reported and how it ended, from the current form and the older ones; what was captured as evidence is
    // the reported person's.
    reportsFiled: {
      reports: await q(
        `SELECT target_type, category, note, status, created_at, closed_at FROM reports WHERE reporter_id = $1 ORDER BY created_at`,
      ),
      chatMessages: await q(`SELECT message_type, reason, status, created_at FROM chat_reports WHERE reporter_id = $1 ORDER BY created_at`),
      pictures: await q(`SELECT target_type, reason, status, created_at FROM image_reports WHERE reporter_id = $1 ORDER BY created_at`),
      posts: await q(`SELECT target_type, reason, status, created_at FROM library_reports WHERE reporter_id = $1 ORDER BY created_at`),
      people: await q(`SELECT category, reason, status, created_at FROM user_reports WHERE reporter_id = $1 ORDER BY created_at`),
    },
    // Each decision on the account as they were told it, with its statement of reasons.
    sanctions: await q(
      `SELECT id, kind, policy, statement, origin, starts_at, ends_at, revoked_at, acknowledged_at, created_at
         FROM sanctions WHERE user_id = $1 ORDER BY created_at`,
    ),
    reviewsAsked: await q(
      `SELECT sanction_id, text, status, decision_note, created_at, decided_at FROM appeals WHERE user_id = $1 ORDER BY created_at`,
    ),
    // Recordings made in their voice: the voice they were linked to, and the lesson and alphabet sounds they recorded.
    recordings: {
      voices: await q(`SELECT voice, linked_at FROM recording_voices WHERE user_id = $1 ORDER BY linked_at`),
      lessonAudio: await q(`SELECT key, text, url, duration_ms, updated_at FROM lesson_audio WHERE recorded_by = $1 ORDER BY key`),
      alphabetAudio: await q(`SELECT key, url, duration_ms, updated_at FROM alphabet_audio WHERE updated_by = $1 ORDER BY key`),
    },
  };
}
