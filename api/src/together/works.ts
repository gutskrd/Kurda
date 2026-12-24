/**
 * What a circle builds together, as the database keeps it (shared `circle-works.ts` has the rules): the work it is at,
 * people's choices, the pieces their learning days lay, and who built what. Reading makes no rows, so a circle's next
 * work is worked out until someone chooses or learns. Everything that writes runs under the circle's row lock.
 */
import type pg from 'pg';
import { CIRCLE_MIN, TOGETHER_GEWHER, isCircleWork, settledWork, togetherWeek, workOffers, workPieces, type CircleWorkKey, type TogetherWork } from '@kurda/shared';
import { mayShareSql } from './fit.js';

type Executor = Pick<pg.PoolClient, 'query'>;

/** A joined person: since when, and the learning days a week of theirs may bring. */
export interface Builder {
  id: string;
  joinedAt: Date;
  share: number;
}

interface WorkRow {
  circle_id: string;
  id: string;
  n: number;
  offers: CircleWorkKey[];
  kind: CircleWorkKey | null;
  needs: number;
  finished: boolean;
  pieces: number;
  choices: Array<{ id: string; kind: CircleWorkKey; at: string }>;
  /** finished, and the asking learner has not taken theirs home */
  waiting: boolean;
  /** the asking learner laid a piece of it, and has had the circle's gems of the week it was finished in */
  helped: boolean;
  paid: boolean;
}

/** A circle's works in order, and what its people built in other circles. */
export interface CircleWorks {
  rows: WorkRow[];
  had: string[];
}

/** The work a circle is at; `id` is null until something of it is written. */
export interface NextWork extends Omit<TogetherWork, 'built' | 'gems'> {
  id: string | null;
}

/** The works of `circleIds` as `userId` sees them. */
export async function worksOf(db: Executor, circleIds: readonly string[], userId: string): Promise<Map<string, CircleWorks>> {
  const out = new Map<string, CircleWorks>(circleIds.map((id) => [id, { rows: [], had: [] }]));
  if (circleIds.length === 0) return out;
  const works = await db.query<WorkRow>(
    `SELECT w.circle_id, w.id, w.n, w.offers, w.kind, w.needs, w.finished_at IS NOT NULL AS finished,
            (SELECT count(*)::int FROM together_pieces p WHERE p.work_id = w.id) AS pieces,
            COALESCE((SELECT json_agg(json_build_object('id', c.user_id, 'kind', c.kind, 'at', c.at) ORDER BY c.at) FROM together_choices c WHERE c.work_id = w.id), '[]') AS choices,
            EXISTS (SELECT 1 FROM together_builders b WHERE b.work_id = w.id AND b.user_id = $2 AND b.taken_at IS NULL) AS waiting,
            EXISTS (SELECT 1 FROM together_pieces p WHERE p.work_id = w.id AND p.user_id = $2) AS helped,
            EXISTS (SELECT 1 FROM together_claims t WHERE t.circle_id = w.circle_id AND t.user_id = $2 AND t.week = w.finished_week) AS paid
       FROM together_works w WHERE w.circle_id = ANY($1::uuid[]) ORDER BY w.n`,
    [circleIds, userId],
  );
  for (const row of works.rows) out.get(row.circle_id)!.rows.push(row);
  const had = await db.query<{ circle_id: string; kind: string }>(
    `SELECT m.circle_id, w.kind FROM together_members m JOIN together_builders b ON b.user_id = m.user_id JOIN together_works w ON w.id = b.work_id
      WHERE m.circle_id = ANY($1::uuid[]) AND m.joined_at IS NOT NULL AND w.circle_id IS DISTINCT FROM m.circle_id`,
    [circleIds],
  );
  for (const row of had.rows) out.get(row.circle_id)!.had.push(row.kind);
  return out;
}

/** The work the circle is at: the one begun, or the next to choose, with only the choices of people still in it. */
export function nextWork(circleId: string, works: CircleWorks | undefined, people: readonly Builder[], now: Date): NextWork {
  const rows = works?.rows ?? [];
  const at = rows.at(-1);
  if (!at || at.finished) {
    const offers = workOffers(circleId, rows.map((r) => r.kind ?? ''), works?.had);
    return { id: null, n: (at?.n ?? 0) + 1, offers, choices: [], kind: null, pieces: 0, of: workPieces(people.map((p) => p.share)) };
  }
  const joined = new Map(people.map((p) => [p.id, p.joinedAt]));
  const choices = at.choices.filter((c) => joined.has(c.id));
  const kind = at.kind ?? settledWork(choices.map((c) => ({ kind: c.kind, at: new Date(c.at), joinedAt: joined.get(c.id)! })), people.length, now, at.pieces >= at.needs);
  return { id: at.id, n: at.n, offers: [at.offers[0]!, at.offers[1]!], choices: choices.map((c) => ({ id: c.id, kind: c.kind })), kind, pieces: Math.min(at.pieces, at.needs), of: at.needs };
}

/** What the learner is shown of it: first a finished work still to be taken home, oldest first, then the one the circle is at. */
export function seenWork(circleId: string, works: CircleWorks | undefined, people: readonly Builder[], now: Date): TogetherWork | null {
  const done = works?.rows.find((r) => r.waiting && r.kind !== null);
  if (done) {
    const gems = done.helped && !done.paid ? TOGETHER_GEWHER : 0;
    return { n: done.n, offers: [done.offers[0]!, done.offers[1]!], choices: [], kind: done.kind, pieces: done.needs, of: done.needs, built: true, gems };
  }
  if (people.length < CIRCLE_MIN) return null;
  const { n, offers, choices, kind, pieces, of } = nextWork(circleId, works, people, now);
  return { n, offers, choices, kind, pieces, of, built: false, gems: TOGETHER_GEWHER };
}

/**
 * Writes one person's choice, or the piece their learning day lays, into the circle's work, settles what it is once it
 * can be, and finishes it when its last piece is there. Answers with the builders of a work finished just now, else
 * nobody. A day lays one piece in a circle, whichever work it went to.
 */
export async function buildOn(
  db: Executor,
  circleId: string,
  work: NextWork,
  people: readonly Builder[],
  what: { by: string; chooses: CircleWorkKey } | { by: string; learned: string },
  now: Date,
): Promise<string[]> {
  if ('learned' in what) {
    const laid = await db.query(
      `SELECT 1 FROM together_pieces p JOIN together_works w ON w.id = p.work_id WHERE p.user_id = $1 AND p.day = $2::date AND w.circle_id = $3`,
      [what.by, what.learned, circleId],
    );
    if (laid.rows[0]) return [];
  }
  const id =
    work.id ??
    (await db.query<{ id: string }>(`INSERT INTO together_works (circle_id, n, offers, needs) VALUES ($1, $2, $3, $4) RETURNING id`, [circleId, work.n, work.offers, work.of]))
      .rows[0]!.id;
  if ('learned' in what) {
    await db.query(`INSERT INTO together_pieces (work_id, user_id, day) VALUES ($1, $2, $3::date)`, [id, what.by, what.learned]);
  } else {
    await db.query(
      `INSERT INTO together_choices (work_id, user_id, kind, at) VALUES ($1, $2, $3, $4) ON CONFLICT (work_id, user_id) DO UPDATE SET kind = EXCLUDED.kind`,
      [id, what.by, what.chooses, now],
    );
  }
  const after = nextWork(circleId, (await worksOf(db, [circleId], what.by)).get(circleId), people, now);
  if (!after.kind) return [];
  if (after.pieces < after.of) {
    await db.query(`UPDATE together_works SET kind = $2 WHERE id = $1 AND kind IS NULL`, [id, after.kind]);
    return [];
  }
  await db.query(`UPDATE together_works SET kind = $2, finished_at = $3, finished_week = $4::date WHERE id = $1`, [id, after.kind, now, togetherWeek(now)]);
  await db.query(`INSERT INTO together_builders (work_id, user_id) SELECT $1, unnest($2::uuid[])`, [id, people.map((p) => p.id)]);
  return people.map((p) => p.id);
}

/** The kinds a learner has built with any circle, which their garden sets down. */
export async function builtBy(db: Executor, userId: string): Promise<Set<string>> {
  const rows = await db.query<{ kind: string }>(`SELECT DISTINCT w.kind FROM together_builders b JOIN together_works w ON w.id = b.work_id WHERE b.user_id = $1`, [userId]);
  return new Set(rows.rows.map((r) => r.kind));
}

/** With whom a learner built each kind, by name, for their own eyes: only people they could still share a circle with. */
export async function builtWith(db: Executor, userId: string): Promise<Partial<Record<CircleWorkKey, string[]>>> {
  const rows = await db.query<{ kind: string; name: string }>(
    `SELECT DISTINCT w.kind, COALESCE(o.display_name, o.username::text) AS name
       FROM together_builders b JOIN together_works w ON w.id = b.work_id JOIN together_builders x ON x.work_id = w.id AND x.user_id <> b.user_id
       JOIN users o ON o.id = x.user_id JOIN users me ON me.id = b.user_id
      WHERE b.user_id = $1 AND o.deleted_at IS NULL AND ${mayShareSql('me', 'o')}
      ORDER BY 1, 2`,
    [userId],
  );
  const out: Partial<Record<CircleWorkKey, string[]>> = {};
  for (const { kind, name } of rows.rows) if (isCircleWork(kind)) (out[kind] ??= []).push(name);
  return out;
}
