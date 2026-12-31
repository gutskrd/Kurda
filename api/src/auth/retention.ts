/**
 * The daily retention of sign-in rows nothing can use again. A rotated or ended refresh token is kept until its expiry,
 * which a rotation brings forward (ROTATED_KEPT_DAYS), so presenting it again is still caught as reuse; a week after
 * that, it and spent email links go.
 */
import type pg from 'pg';
import { deleteInBatches } from '../db/batches.js';

/** Days a row is kept past its expiry, so a question about a recent sign-in or link can still be answered. */
export const SPENT_KEPT_DAYS = 7;

/** Deletes expired refresh tokens and email links past SPENT_KEPT_DAYS; idempotent, so any instance may run it daily. */
export async function pruneSpentTokens(db: Pick<pg.Pool, 'query'>): Promise<number> {
  const where = `expires_at < now() - make_interval(days => $1::int)`;
  const sessions = await deleteInBatches(db, 'refresh_tokens', where, [SPENT_KEPT_DAYS]);
  const links = await deleteInBatches(db, 'email_tokens', where, [SPENT_KEPT_DAYS]);
  return sessions + links;
}
