/**
 * A signal for staff when a known adult's gifts keep reaching minors outside their family: gifts to three or more
 * different minors in 30 days, or five or more to one minor. The gifts still go, since most such gifts are kind; this
 * opens a moderation case about the adult, or raises the open one, so a person looks at the pattern.
 *
 * A case staff have closed covers the gifts made before it closed, so the count starts again after their decision and
 * a dismissed pattern alerts again only once new gifts make one of their own.
 */
import type { Executor } from '../moderation/tx.js';
import { OPEN_CASE_PREDICATE } from '../moderation/reports-service.js';
import { minorSql, notKnownAdultSql } from '../users/age.js';

/** The window the gifts are counted over, in days. */
export const GIFT_WATCH_DAYS = 30;
/** Different minors given gifts in the window that make a pattern. */
export const GIFT_WATCH_MINORS = 3;
/** Gifts to one minor in the window that make a pattern; several of one gift at once count as that many. */
export const GIFT_WATCH_TO_ONE = 5;

interface Recipient {
  user_id: string;
  username: string | null;
  gifts: number;
  in_batch: boolean;
}

/** The case's reference: one open case per adult, apart from any case people's reports opened about them. */
const refOf = (adultId: string): string => `gifts:${adultId}`;

/**
 * Looks at the sender's gifts after a send (`batchId`) and opens or raises the case when that send reached a minor and
 * the window holds a pattern. Returns the case's id when it did, null otherwise.
 */
export async function watchGiftsToMinors(db: Executor, fromId: string, batchId: string): Promise<string | null> {
  const sender = await db.query<{ username: string | null }>(
    `SELECT f.username FROM users f WHERE f.id = $1 AND f.kind <> 'child' AND NOT f.guest AND NOT ${notKnownAdultSql('f')}`,
    [fromId],
  );
  if (!sender.rows[0]) return null;
  const ref = refOf(fromId);
  const { rows } = await db.query<Recipient>(
    `SELECT g.to_user_id AS user_id, t.username, sum(g.quantity)::int AS gifts, bool_or(g.batch_id = $2) AS in_batch
       FROM gifts g JOIN users t ON t.id = g.to_user_id
      WHERE g.from_user_id = $1
        AND g.created_at > now() - make_interval(days => $3)
        AND g.created_at > COALESCE((SELECT max(c.resolved_at) FROM moderation_cases c
                                      WHERE c.source = 'report' AND c.source_ref = $4 AND NOT c.${OPEN_CASE_PREDICATE}), '-infinity')
        AND (t.kind = 'child' OR ${minorSql('t')})
        AND NOT EXISTS (SELECT 1 FROM family_members fa JOIN family_members fb ON fb.family_id = fa.family_id
                         WHERE fa.user_id = g.from_user_id AND fb.user_id = t.id)
        AND NOT EXISTS (SELECT 1 FROM parental_links pl
                         WHERE pl.ended_at IS NULL
                           AND ((pl.parent_id = g.from_user_id AND pl.teen_id = t.id) OR (pl.parent_id = t.id AND pl.teen_id = g.from_user_id)))
      GROUP BY g.to_user_id, t.username
      ORDER BY gifts DESC, t.username`,
    [fromId, batchId, GIFT_WATCH_DAYS, ref],
  );
  if (!rows.some((r) => r.in_batch)) return null;
  const mostToOne = Math.max(0, ...rows.map((r) => r.gifts));
  if (rows.length < GIFT_WATCH_MINORS && mostToOne < GIFT_WATCH_TO_ONE) return null;

  const evidence = {
    giftsToMinors: {
      days: GIFT_WATCH_DAYS,
      minors: rows.length,
      mostToOne,
      recipients: rows.map((r) => ({ username: r.username, userId: r.user_id, gifts: r.gifts })),
    },
  };
  const who = sender.rows[0].username ? `@${sender.rows[0].username}` : 'An adult';
  const summary = `${who} gave gifts to ${rows.length} ${rows.length === 1 ? 'minor' : 'minors'} outside their family in ${GIFT_WATCH_DAYS} days, at most ${mostToOne} to one`;
  const find = () => db.query<{ id: string }>(`SELECT id FROM moderation_cases WHERE source = 'report' AND source_ref = $1 AND ${OPEN_CASE_PREDICATE}`, [ref]);
  const open = (await find()).rows[0]?.id;
  if (!open) {
    const made = await db.query<{ id: string }>(
      `INSERT INTO moderation_cases (source, source_ref, subject_user_id, severity, priority, category, minor_involved, summary, evidence,
                                     source_created_at, target_type, target_id, first_reported_at, last_reported_at)
       VALUES ('report', $1, $2::uuid, 80, 1, 'child_safety', true, $3, $4::jsonb, now(), 'user', $2::text, now(), now())
       ON CONFLICT (source, source_ref) WHERE ${OPEN_CASE_PREDICATE} DO NOTHING
       RETURNING id`,
      [ref, fromId, summary, JSON.stringify(evidence)],
    );
    if (made.rows[0]) return made.rows[0].id;
  }
  const raised = await db.query<{ id: string }>(
    `UPDATE moderation_cases SET summary = $2, evidence = $3::jsonb, priority = LEAST(priority, 1), minor_involved = true,
            last_reported_at = now(), updated_at = now()
      WHERE source = 'report' AND source_ref = $1 AND ${OPEN_CASE_PREDICATE}
      RETURNING id`,
    [ref, summary, JSON.stringify(evidence)],
  );
  return raised.rows[0]?.id ?? null;
}
