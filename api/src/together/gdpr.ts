/**
 * Learning together in a data export and an erasure: the circles someone was in or asked to, what they chose and built
 * there, the gems they collected,
 * their counted weeks, their milestones with the cheers they were given, and the cheers they gave. Accounts are
 * anonymised rather than deleted, so erasing removes these rows by hand.
 */
import type pg from 'pg';
import { endEmpty } from './service.js';

type Executor = Pick<pg.PoolClient, 'query'>;

/** Removes the person from learning together; a circle nobody is left in ends. */
export async function eraseTogether(db: Executor, userId: string): Promise<void> {
  const left = await db.query<{ circle_id: string }>(`DELETE FROM together_members WHERE user_id = $1 RETURNING circle_id`, [userId]);
  await endEmpty(
    db,
    left.rows.map((r) => r.circle_id),
  );
  await db.query(`UPDATE together_members SET asked_by = NULL WHERE asked_by = $1`, [userId]);
  await db.query(`UPDATE together_circles SET created_by = NULL WHERE created_by = $1`, [userId]);
  await db.query(`DELETE FROM together_choices WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM together_builders WHERE user_id = $1`, [userId]);
  // what they laid stays laid for the others, without saying by whom
  await db.query(`UPDATE together_pieces SET user_id = NULL WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM together_claims WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM learning_weeks WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM friend_milestones WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM milestone_cheers WHERE from_id = $1`, [userId]);
  await db.query(`DELETE FROM cheer_told_days WHERE user_id = $1`, [userId]);
}

/** The person's learning together, for their data export. */
export async function exportTogether(db: Executor, userId: string): Promise<Record<string, unknown>> {
  const circles = await db.query(
    `SELECT m.circle_id, m.asked_at, m.joined_at, a.username AS asked_by,
            (SELECT array_agg(u.username ORDER BY o.joined_at NULLS LAST) FROM together_members o JOIN users u ON u.id = o.user_id
              WHERE o.circle_id = m.circle_id AND o.user_id <> $1 AND u.deleted_at IS NULL) AS with_people
       FROM together_members m LEFT JOIN users a ON a.id = m.asked_by
      WHERE m.user_id = $1 ORDER BY m.asked_at`,
    [userId],
  );
  const works = await db.query(
    `SELECT w.circle_id, w.kind AS built, w.finished_at, b.taken_at, c.kind AS chose, c.at AS chose_at,
            (SELECT array_agg(p.day ORDER BY p.day) FROM together_pieces p WHERE p.work_id = w.id AND p.user_id = $1) AS pieces
       FROM together_works w LEFT JOIN together_builders b ON b.work_id = w.id AND b.user_id = $1
       LEFT JOIN together_choices c ON c.work_id = w.id AND c.user_id = $1
      WHERE b.user_id IS NOT NULL OR c.user_id IS NOT NULL OR EXISTS (SELECT 1 FROM together_pieces p WHERE p.work_id = w.id AND p.user_id = $1)
      ORDER BY w.created_at`,
    [userId],
  );
  const claims = await db.query(`SELECT circle_id, week, gems, claimed_at FROM together_claims WHERE user_id = $1 ORDER BY week`, [userId]);
  const weeks = await db.query(`SELECT week, days, sessions FROM learning_weeks WHERE user_id = $1 ORDER BY week`, [userId]);
  const milestones = await db.query(
    `SELECT fm.kind, fm.value, fm.at,
            COALESCE((SELECT json_agg(json_build_object('from', u.username, 'cheer', mc.cheer, 'at', mc.at) ORDER BY mc.at)
                        FROM milestone_cheers mc JOIN users u ON u.id = mc.from_id WHERE mc.milestone_id = fm.id), '[]') AS cheers
       FROM friend_milestones fm WHERE fm.user_id = $1 ORDER BY fm.at`,
    [userId],
  );
  const given = await db.query(
    `SELECT u.username AS to_person, fm.kind, fm.value, mc.cheer, mc.at
       FROM milestone_cheers mc JOIN friend_milestones fm ON fm.id = mc.milestone_id JOIN users u ON u.id = fm.user_id
      WHERE mc.from_id = $1 ORDER BY mc.at`,
    [userId],
  );
  return { circles: circles.rows, circleWorks: works.rows, goalGems: claims.rows, learningWeeks: weeks.rows, milestones: milestones.rows, cheersGiven: given.rows };
}
