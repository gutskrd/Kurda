/** Road certificates in a person's data export: every one issued to them, oldest first, as printed and with its state. */
import type pg from 'pg';

export async function exportCertificates(db: Pick<pg.Pool, 'query'>, userId: string): Promise<unknown[]> {
  const { rows } = await db.query(
    `SELECT code, course, name, locale, tier, chapters, lessons, to_char(earned_on, 'YYYY-MM-DD') AS "earnedOn", reason,
            issued_at AS "issuedAt", replaced_by IS NOT NULL AS replaced, withdrawn_at AS "withdrawnAt", withdrawn_reason AS "withdrawnReason"
       FROM certificates WHERE user_id = $1 ORDER BY issued_at, id`,
    [userId],
  );
  return rows;
}
