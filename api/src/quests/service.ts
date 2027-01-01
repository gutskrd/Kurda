import type pg from 'pg';
import { CHEST_GEWHER_FIXED, CHEST_HOLDS_POTION, FIRST_CHEST_GEWHER, QUEST_KINDS, memberPay, type ChestOpening, type ChestTier, type Quest, type QuestDay, type QuestKind, type QuestStep } from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import type { WalletService } from '../wallet/service.js';
import { assertEconomyNotHeld } from '../economy/standing.js';
import { isPremiumActive, memberZerUntilSql } from '../cosmetics/access.js';
import { earnWithin } from '../earn/service.js';
import { earnGewherWithin, firstGewherKey } from '../earn/gewher.js';
import { localDate, safeTimeZone, shiftDate } from '../streaks/streak-logic.js';
import { findPotion } from '../potions/service.js';
import { notKnownAdultSql } from '../users/age.js';
import { childSql } from '../users/kind.js';
import { CHEST_ZER_FIXED, CLAIM_DAYS, chestAmount, chestGems, chestHolds, dayQuests, parseQuestId, pickQuests, questId, questMoves, type QuestEvent } from './daily.js';

/** Executor: a pool or a client, so quests can move inside a completion's transaction. */
type Executor = Pick<pg.Pool, 'query'>;

/** The Zêr ledger's reason for a quest's chest. */
export const QUEST_LEDGER_REASON = 'daily_quest';

const TIERS: readonly ChestTier[] = ['common', 'rare', 'epic'];

/** A day's quests as unnest() takes them: kinds, targets and chests. */
function pickedColumns(userId: string, day: string): [string[], number[], string[]] {
  const picked = pickQuests(userId, day);
  return [picked.map((q) => q.kind), picked.map((q) => q.target), picked.map((q) => q.chest)];
}

/** In the order QUEST_KINDS lists them, which puts keeping the streak first. */
function inKindOrder<T extends { kind: QuestKind }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => QUEST_KINDS.indexOf(a.kind) - QUEST_KINDS.indexOf(b.kind));
}

/** A quest's progress after a session's move: up by what it added or to a total it reached, capped at the target, never down. */
const MOVED = '(SELECT LEAST(q.target, GREATEST(q.progress + w.add, w.at_least)) FROM want w WHERE w.kind = q.kind)';

/**
 * Moves today's quests for one finished learning session inside its completion transaction, and reports which moved
 * and how far. Called once per completion, so a session never moves them twice. One statement: every kind is offered
 * with the session's moves; existing quests move, and a day with none is given its three (the same the read makes),
 * so a day keeps the quests it began with, including ones a concurrent read just made. `before` is the value at the
 * statement's start, for reporting; the update works on the stored row, so no move is lost. A child's profile has no
 * quests, so its sessions make and move none.
 */
export async function moveQuests(
  db: Executor,
  userId: string,
  timeZone: string,
  event: QuestEvent,
  now: Date = new Date(),
): Promise<QuestStep[]> {
  const day = localDate(now, timeZone);
  const offered = dayQuests(userId, day);
  const moves = questMoves(event);
  const res = await db.query<{ kind: QuestKind; target: number; chest: ChestTier; progress: number; claimed: boolean; was: number }>(
    `WITH want (kind, target, chest, picked, add, at_least) AS (
       SELECT * FROM unnest($3::text[], $4::int[], $5::text[], $6::boolean[], $7::int[], $8::int[])
     ), before AS (
       SELECT kind, progress FROM user_quests WHERE user_id = $1 AND day = $2::date
     )
     INSERT INTO user_quests AS q (user_id, day, kind, target, chest, progress, done_at)
     SELECT $1::uuid, $2::date, w.kind, w.target, w.chest, LEAST(w.target, GREATEST(w.add, w.at_least)),
            CASE WHEN GREATEST(w.add, w.at_least) >= w.target THEN now() END
       FROM want w
      WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = $1 AND ${childSql('u')})
        AND (EXISTS (SELECT 1 FROM before b WHERE b.kind = w.kind) OR (w.picked AND NOT EXISTS (SELECT 1 FROM before)))
     ON CONFLICT (user_id, day, kind) DO UPDATE
        SET progress = ${MOVED}, done_at = CASE WHEN ${MOVED} >= q.target THEN now() END
      WHERE ${MOVED} > q.progress
     RETURNING q.kind, q.target, q.chest, q.progress, q.claimed_at IS NOT NULL AS claimed,
               COALESCE((SELECT b.progress FROM before b WHERE b.kind = q.kind), 0) AS was`,
    [
      userId,
      day,
      offered.map((q) => q.kind),
      offered.map((q) => q.target),
      offered.map((q) => q.chest),
      offered.map((q) => q.picked),
      offered.map((q) => moves[q.kind].add),
      offered.map((q) => moves[q.kind].atLeast),
    ],
  );
  return inKindOrder(res.rows)
    .filter((row) => row.progress > row.was)
    .map((row) => ({
      id: questId(day, row.kind),
      kind: row.kind,
      target: row.target,
      chest: row.chest,
      from: row.was,
      to: row.progress,
      claimable: row.progress >= row.target && !row.claimed,
    }));
}

/**
 * Daily quests: today's three for the Learn screen, and opening finished chests. Days are the learner's own time
 * zone, as for the streak; progress moves in `moveQuests` with the session that caused it.
 */
export class DailyQuestService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly wallet: WalletService,
  ) {}

  /**
   * The learner's time zone; whether they are a Hevalo+ member, the only learners whose chests hold Zêr; and whether
   * their chests hold fixed amounts: a guest, a child's profile or anyone not known to be an adult never gets a draw.
   */
  private async account(userId: string, now: Date): Promise<{ tz: string; plus: boolean; fixed: boolean }> {
    const res = await askOften<{ timezone: string | null; premium_until: Date | null; fixed: boolean }>(
      this.pool,
      `SELECT u.timezone, ${memberZerUntilSql('u')} AS premium_until, (u.guest OR u.kind = 'child' OR ${notKnownAdultSql('u')}) AS fixed
         FROM users u WHERE u.id = $1`,
      [userId],
    );
    const row = res.rows[0];
    return { tz: safeTimeZone(row?.timezone), plus: isPremiumActive(row?.premium_until ?? null, now), fixed: row?.fixed ?? true };
  }

  /**
   * Today's three quests (made on the day's first look), this calendar month's finished count, and earlier chests
   * still waiting. Read on every Learn visit, so one statement in the learner's time zone.
   */
  async today(userId: string, now: Date = new Date()): Promise<QuestDay> {
    const { tz, plus, fixed } = await this.account(userId, now);
    return this.read(userId, localDate(now, tz), tz, { member: plus, fixed }, true);
  }

  /**
   * The read itself. It also lifts today's XP quest to the XP earned on the learner's day, wherever it was paid (stories,
   * games, riddles as well as lessons), so the quest never trails the daily goal; it never moves a quest down.
   */
  private async read(userId: string, day: string, tz: string, who: { member: boolean; fixed: boolean }, firstTry: boolean): Promise<QuestDay> {
    const [kinds, targets, chests] = pickedColumns(userId, day);
    const res = await askOften<{
      day: string;
      kind: QuestKind;
      target: number;
      progress: number;
      chest: ChestTier;
      claimed: boolean;
      month_done: number;
      month_from: string | null;
    }>(
      this.pool,
      `WITH earned AS (
         SELECT COALESCE(SUM(amount), 0)::int AS xp FROM xp_ledger
          WHERE user_id = $1 AND created_at >= ($2::date::timestamp AT TIME ZONE $8::text)
            AND created_at < (($2::date + 1)::timestamp AT TIME ZONE $8::text)
       ), want (kind, target, chest) AS (
         SELECT * FROM unnest($3::text[], $4::int[], $5::text[])
       ), made AS (
         -- a quest made behind XP already earned today starts where that XP has it
         INSERT INTO user_quests (user_id, day, kind, target, chest, progress, done_at)
         SELECT $1::uuid, $2::date, w.kind, w.target, w.chest,
                CASE WHEN w.kind = 'xp' THEN LEAST(w.target, e.xp) ELSE 0 END,
                CASE WHEN w.kind = 'xp' AND e.xp >= w.target THEN now() END
           FROM want w CROSS JOIN earned e
          WHERE NOT EXISTS (SELECT 1 FROM user_quests WHERE user_id = $1 AND day = $2::date)
         ON CONFLICT (user_id, day, kind) DO NOTHING
         RETURNING kind, target, progress, chest, claimed_at, done_at IS NOT NULL AS done
       ), lifted AS (
         UPDATE user_quests q SET progress = LEAST(q.target, e.xp), done_at = CASE WHEN e.xp >= q.target THEN now() END
           FROM earned e
          WHERE q.user_id = $1 AND q.day = $2::date AND q.kind = 'xp' AND LEAST(q.target, e.xp) > q.progress
         RETURNING q.kind, q.progress, q.done_at IS NOT NULL AS done
       ), shown AS (
         SELECT $2::date AS day, kind, target, progress, chest, claimed_at FROM made
         UNION ALL
         -- the statement reads rows as they were before it, so a lifted quest is read from what the lift wrote
         SELECT q.day, q.kind, q.target, COALESCE(l.progress, q.progress), q.chest, q.claimed_at
           FROM user_quests q LEFT JOIN lifted l ON l.kind = q.kind
          WHERE q.user_id = $1 AND q.day = $2::date
         UNION ALL
         -- earlier days' chests still waiting: done, not opened, within the days a chest waits
         SELECT day, kind, target, progress, chest, claimed_at FROM user_quests
          WHERE user_id = $1 AND day >= $7::date AND day < $2::date AND done_at IS NOT NULL AND claimed_at IS NULL
       )
       SELECT day::text, kind, target, progress, chest, claimed_at IS NOT NULL AS claimed,
              (SELECT count(*)::int FROM user_quests
                WHERE user_id = $1 AND day >= $6::date AND day <= $2::date AND done_at IS NOT NULL)
                + (SELECT count(*)::int FROM made WHERE done) + (SELECT count(*)::int FROM lifted WHERE done) AS month_done,
              (SELECT min(day)::text FROM user_quests WHERE user_id = $1 AND day >= $6::date AND day <= $2::date) AS month_from
         FROM shown`,
      [userId, day, kinds, targets, chests, `${day.slice(0, 8)}01`, shiftDate(day, 1 - CLAIM_DAYS), tz],
    );
    const todays = res.rows.filter((row) => row.day === day);
    // Made at the same moment by another request: this statement's snapshot predates those rows, the next one's does not.
    if (todays.length === 0 && firstTry) return this.read(userId, day, tz, who, false);
    const toQuest = (row: (typeof res.rows)[number]): Quest => ({
      id: questId(row.day, row.kind),
      kind: row.kind,
      target: row.target,
      progress: row.progress,
      chest: row.chest,
      claimable: row.progress >= row.target && !row.claimed,
      claimed: row.claimed,
      holds: chestHolds(row.chest, who),
    });
    // newest day first, each day's in the order its quests are shown
    const waiting = inKindOrder(res.rows.filter((row) => row.day !== day)).sort((a, b) => b.day.localeCompare(a.day));
    // The statement cannot see the rows it made itself, so a month's first day reads no earlier day: it starts today.
    const monthFrom = res.rows[0]?.month_from ?? day;
    return { date: day, quests: inKindOrder(todays).map(toQuest), monthDone: res.rows[0]?.month_done ?? 0, monthFrom, waiting: waiting.map(toQuest) };
  }

  /**
   * Opens a finished quest's chest: its Zêr once, through the wallet and ledger, as earned Zêr under the daily cap. Any
   * quest of the last CLAIM_DAYS days may be opened. The amount is a hash of who and which quest (`chestAmount`), and
   * nothing for anyone not a Hevalo+ member, so a retry never redraws; the quest is marked opened by a conditional update
   * in the credit's transaction, so of two concurrent claims only one opens it. A rare or epic chest also holds a potion
   * for every learner (`CHEST_HOLDS_POTION`), kept while the shelf has room. Every chest holds gems for the garden, for
   * everyone (`chestGems`), and the first a learner ever opens holds `FIRST_CHEST_GEWHER` more, paid once. Anyone not
   * known to be an adult is paid the fixed amounts their chest showed (`CHEST_ZER_FIXED`, `CHEST_GEWHER_FIXED`).
   */
  async claim(userId: string, id: string, now: Date = new Date()): Promise<ChestOpening> {
    const quest = parseQuestId(id);
    if (!quest) throw new AppError('QUEST_NOT_FOUND', 404, 'no such quest');
    // a confirmed bot or a payment-fraud hold opens no chest (economy/standing.ts)
    await assertEconomyNotHeld(this.pool, userId, 'rewards');
    const { tz, plus, fixed } = await this.account(userId, now);
    const today = localDate(now, tz);
    if (quest.day > today || quest.day <= shiftDate(today, -CLAIM_DAYS)) throw new AppError('QUEST_NOT_FOUND', 404, 'no such quest');
    const amounts = TIERS.map((tier) => memberPay(fixed ? CHEST_ZER_FIXED[tier] : chestAmount(tier, userId, id), plus));

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const opened = await client.query<{ chest: ChestTier; amount: number }>(
        `UPDATE user_quests SET claimed_at = now(),
                amount = CASE chest WHEN 'common' THEN $4::int WHEN 'rare' THEN $5::int ELSE $6::int END
          WHERE user_id = $1 AND day = $2::date AND kind = $3 AND done_at IS NOT NULL AND claimed_at IS NULL
          RETURNING chest, amount`,
        [userId, quest.day, quest.kind, ...amounts],
      );
      const row = opened.rows[0];
      if (!row) {
        // Nothing opened: say why (no such quest, already opened, or not done); the catch below rolls back.
        const found = await client.query<{ claimed: boolean }>(
          `SELECT claimed_at IS NOT NULL AS claimed FROM user_quests WHERE user_id = $1 AND day = $2::date AND kind = $3`,
          [userId, quest.day, quest.kind],
        );
        const state = found.rows[0];
        if (!state) throw new AppError('QUEST_NOT_FOUND', 404, 'no such quest');
        if (state.claimed) throw new AppError('QUEST_CLAIMED', 409, 'this chest is already open');
        throw new AppError('QUEST_NOT_DONE', 409, 'this quest is not done yet');
      }
      const paid = await earnWithin(client, this.wallet, {
        userId,
        amount: row.amount,
        reason: QUEST_LEDGER_REASON,
        refId: id,
        idempotencyKey: `daily-quest:${userId}:${id}`,
        now,
      });
      // the chest records what it paid, which the daily cap can make less than it held
      if (paid.granted !== row.amount) {
        await client.query(`UPDATE user_quests SET amount = $4 WHERE user_id = $1 AND day = $2::date AND kind = $3`, [
          userId,
          quest.day,
          quest.kind,
          paid.granted,
        ]);
      }
      // the gems after the Zêr, the purse's one lock order (earn/gewher.ts)
      const gems = await earnGewherWithin(client, this.wallet, {
        userId,
        amount: fixed ? CHEST_GEWHER_FIXED[row.chest] : chestGems(row.chest, userId, id),
        source: 'chest',
        refId: id,
        idempotencyKey: `chest-gems:${userId}:${id}`,
      });
      const first = await earnGewherWithin(client, this.wallet, {
        userId,
        amount: FIRST_CHEST_GEWHER,
        source: 'first_chest',
        refId: id,
        idempotencyKey: firstGewherKey(userId),
      });
      await client.query(`UPDATE user_quests SET gewher = $4 WHERE user_id = $1 AND day = $2::date AND kind = $3`, [
        userId,
        quest.day,
        quest.kind,
        gems.granted + first.granted,
      ]);
      const purse = await client.query<{ currency: string; balance: number }>(
        `SELECT currency, balance FROM wallet_balances WHERE user_id = $1 AND currency IN ('zer', 'gewher')`,
        [userId],
      );
      const held = (currency: string): number => purse.rows.find((r) => r.currency === currency)?.balance ?? 0;
      // the better chests hold a potion for every learner, member or not
      const potion = CHEST_HOLDS_POTION[row.chest] && (await findPotion(client, userId, id));
      await client.query('COMMIT');
      return {
        questId: id,
        tier: row.chest,
        currency: 'zer',
        amount: paid.granted,
        balance: held('zer'),
        earnsZer: plus,
        gewher: gems.granted + first.granted,
        gewherBalance: held('gewher'),
        ...(first.granted > 0 ? { firstGewher: first.granted } : {}),
        ...(potion ? { potion: true as const } : {}),
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}
