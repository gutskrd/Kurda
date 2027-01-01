/**
 * Hevalo+ as a gift (shared `PLUS_GIFTS`): a store purchase of its own that lands in the buyer's gift bag, is given from
 * there through the gift send path (gifts/service.ts) under its rules and these, and becomes time on the recipient's
 * membership (gift-time.ts). The product and its length come only from the store's verified transaction; one transaction
 * makes one gift, ever, under a unique constraint, so neither a retry nor a second account can land it twice. A refund
 * takes the gift out of the bag, or takes back from its recipient what is unused; never Zêr. Every step is written to
 * the append-only `plus_gift_events`.
 *
 * Who may be given one: never a child's profile, which a family plan covers; someone under 18 or of unknown age only
 * from their own parent (parental controls); anyone else under the normal gift rules. A giver gives at most
 * `PLUS_GIFTS_PER_DAY` a UTC day, and nobody holds more than `PLUS_GIFT_MAX_DAYS` of gifted time still to come.
 */
import type pg from 'pg';
import {
  BAG_MAX_EACH,
  PLUS_GIFT_MAX_DAYS,
  PLUS_GIFTS,
  PLUS_GIFTS_PER_DAY,
  plusGiftForSku,
  type BagEntry,
  type PlusGift,
  type PlusGiftHold,
  type PlusGiftId,
  type PlusGiftLanding,
  type PlusGiftReceived,
  type PlusGiftTime,
  type PlusGiftTimeState,
} from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import type { Executor } from '../moderation/tx.js';
import type { PublicUrl } from '../cosmetics/access.js';
import { notKnownAdultSql } from '../users/age.js';
import { leaveDueSql } from '../parental/supervision.js';
import { bagEntries, lockZerRow, takeFromBagWithin } from '../gifts/bag.js';
import { giftSenderShownSql, SENDER_COLUMNS, toSender, type SenderRow } from '../gifts/cards.js';
import type { IapPlatform, VerifiedReceipt } from '../iap/verifier.js';
import { lockStoreTransaction, storeTransactionClosed } from '../iap/locks.js';
import type { FraudService } from '../fraud/service.js';
import type { WalletService } from '../wallet/service.js';
import { DAY_MS, giftedTimeAhead, lockPlusGiftTime, settlePlusGiftTime } from './gift-time.js';
import { takeBackBoxes } from './members-box.js';

const PLUS_SKUS = PLUS_GIFTS.map((g) => g.sku);

/** The start of today in UTC, as the giver's day counts. */
const UTC_DAY_START = `(date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')`;

type EventKind = 'bought' | 'given' | 'taken_back' | 'refunded';

async function record(db: Executor, plusGiftId: string, kind: EventKind, userId: string, ms = 0): Promise<void> {
  await db.query(`INSERT INTO plus_gift_events (plus_gift_id, kind, user_id, ms) VALUES ($1, $2, $3, $4)`, [plusGiftId, kind, userId, ms]);
}

// ─────────────────────────────────────────────────────────────── bought

/**
 * A verified store purchase of a Hevalo+ gift, put in the buyer's bag. The receipt row and the gift row are each unique
 * per store transaction, and the first redeem to insert them wins: a retry or restore by the buyer answers `duplicate`,
 * and the same transaction from another account is refused. A bag already full of that gift refuses it, so the store
 * keeps the purchase unfinished and the app tries again once some are given.
 */
export async function redeemPlusGift(
  pool: pg.Pool,
  fraud: FraudService,
  userId: string,
  platform: IapPlatform,
  verified: VerifiedReceipt,
  gift: PlusGift,
): Promise<{ kind: 'plus_gift'; gift: PlusGiftId; duplicate: boolean; bag: BagEntry[] }> {
  // the app buys one at a time; a purchase of several is never turned into one gift and the rest lost
  if ((verified.quantity ?? 1) !== 1) throw new AppError('BAD_QUANTITY', 400, 'a Hevalo+ gift is bought one at a time');
  const client = await pool.connect();
  let duplicate = false;
  try {
    await client.query('BEGIN');
    await lockStoreTransaction(client, platform, verified.transactionId);
    // refunded by the store before it was ever redeemed, or redeemed before its receipt's years ran out: it gives nothing
    if (await storeTransactionClosed(client, platform, verified.transactionId)) throw new AppError('INVALID_RECEIPT', 400, 'receipt failed validation');
    const receipt = await client.query<{ id: string }>(
      `INSERT INTO iap_receipts (user_id, platform, transaction_id, product_id, environment, zer)
       VALUES ($1, $2, $3, $4, $5, 0)
       ON CONFLICT (platform, transaction_id) DO NOTHING
       RETURNING id`,
      [userId, platform, verified.transactionId, verified.productId, verified.environment],
    );
    if (!receipt.rows[0]) {
      const prior = await client.query<{ user_id: string }>(`SELECT user_id FROM iap_receipts WHERE platform = $1 AND transaction_id = $2`, [
        platform,
        verified.transactionId,
      ]);
      if (prior.rows[0]?.user_id !== userId) throw new AppError('OTHER_ACCOUNT', 409, 'this purchase was made from another Hevalo account');
      duplicate = true;
    } else {
      // the Zêr row before the bag, the one order every path takes (gifts/bag.ts)
      await lockZerRow(client, userId);
      await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [`gift-bag:${userId}`]);
      const held = await client.query<{ count: number }>(`SELECT count FROM gift_bag WHERE user_id = $1 AND sku = $2`, [userId, gift.sku]);
      if ((held.rows[0]?.count ?? 0) >= BAG_MAX_EACH) {
        throw new AppError('BAG_FULL', 409, 'your gift bag has no room for another of these; give some away first');
      }
      const made = await client.query<{ id: string }>(
        `INSERT INTO plus_gifts (buyer_id, platform, transaction_id, product_id, sku, days) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [userId, platform, verified.transactionId, verified.productId, gift.sku, gift.days],
      );
      await client.query(
        `INSERT INTO gift_bag (user_id, sku, count) VALUES ($1, $2, 1)
         ON CONFLICT (user_id, sku) DO UPDATE SET count = gift_bag.count + 1, updated_at = now()`,
        [userId, gift.sku],
      );
      // told at once by the purchase's own answer, so no later line about it; never counted in the five earned a day
      await client.query(
        `INSERT INTO gift_bag_grants (user_id, sku, source, ref, granted_on, seen_at, quantity)
         VALUES ($1, $2, 'plus', $3, (now() AT TIME ZONE 'UTC')::date, now(), 1)`,
        [userId, gift.sku, `${platform}:${verified.transactionId}`],
      );
      await record(client, made.rows[0]!.id, 'bought', userId, gift.days * DAY_MS);
      // The same fraud rules as a pack's. A gift still lands in the bag, since a held account can give nothing, and its
      // receipt stays granted: it holds no Zêr for a review's release to pay.
      const { verdict, signals } = await fraud.assess(client, userId, { receiptReusedAcrossAccounts: false, familyShared: false });
      if (verdict.hold) {
        await fraud.hold(client, { userId, receiptId: null, flags: verdict.flags, evidence: { ...signals, transactionId: verified.transactionId, plusGift: gift.sku } });
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
  return { kind: 'plus_gift', gift: gift.id, duplicate, bag: await bagEntries(pool, userId, () => null) };
}

// ─────────────────────────────────────────────────────────────── given

/**
 * Whether `fromId` may give `toId` a Hevalo+ gift now, as far as who they are and the giver's day go: null when they
 * may. Never a child's profile; someone under 18 or of unknown age only from a parent linked to them now. The same answer
 * for both, so the sheet does not tell anyone how old a friend is.
 */
export async function plusGiftRefusal(db: Executor, fromId: string, toId: string, now: Date = new Date()): Promise<'not_allowed' | 'day_limit' | null> {
  const r = await db.query<{ child: boolean; young: boolean; parent: boolean; today: number }>(
    `SELECT u.kind = 'child' AS child, ${notKnownAdultSql('u')} AS young,
            EXISTS (SELECT 1 FROM parental_links l WHERE l.parent_id = $2 AND l.teen_id = u.id AND l.ended_at IS NULL
                       AND NOT COALESCE(${leaveDueSql('l', '$3')}, false)) AS parent,
            (SELECT count(*)::int FROM gifts g WHERE g.from_user_id = $2 AND g.sku = ANY($4::text[]) AND g.created_at >= ${UTC_DAY_START}) AS today
       FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL`,
    [toId, fromId, now, PLUS_SKUS],
  );
  const row = r.rows[0];
  if (!row || row.child || (row.young && !row.parent)) return 'not_allowed';
  if (row.today >= PLUS_GIFTS_PER_DAY) return 'day_limit';
  return null;
}

/** Refuses a Hevalo+ gift that may not go, with a reason code the apps can say. */
export function plusGiftRefused(reason: 'not_allowed' | 'day_limit' | 'full'): AppError {
  if (reason === 'not_allowed') return new AppError('PLUS_GIFT_NOT_ALLOWED', 403, 'Hevalo+ cannot be given to this person');
  if (reason === 'day_limit') {
    return new AppError('PLUS_GIFT_DAY_LIMIT', 429, `at most ${PLUS_GIFTS_PER_DAY} Hevalo+ gifts can be given in a day`, { max: PLUS_GIFTS_PER_DAY });
  }
  return new AppError('PLUS_GIFT_FULL', 409, `this person already has as much gifted Hevalo+ waiting as anyone may: ${PLUS_GIFT_MAX_DAYS} days`, {
    maxDays: PLUS_GIFT_MAX_DAYS,
  });
}

/**
 * Inside a send's transaction, with the giver's gift lock held: holds the recipient's gifted time and refuses a gift
 * that would take it past `PLUS_GIFT_MAX_DAYS`.
 */
export async function assertPlusGiftFits(client: pg.PoolClient, toId: string, gift: PlusGift, now: Date): Promise<void> {
  await lockPlusGiftTime(client, toId);
  if ((await giftedTimeAhead(client, toId, now)) + gift.days * DAY_MS > PLUS_GIFT_MAX_DAYS * DAY_MS) throw plusGiftRefused('full');
}

/**
 * The gift leaves the giver's bag for `toId` inside the send's transaction, which has already taken one from the bag's
 * count: the oldest one bought is marked given to them, with its time in their bank, and their time is laid out again.
 * False when the bag holds no such gift, which rolls the send back.
 */
export async function givePlusGiftWithin(
  client: pg.PoolClient,
  input: { fromId: string; toId: string; gift: PlusGift; giftId: string; now: Date },
): Promise<PlusGiftLanding | null> {
  const { fromId, toId, gift, giftId, now } = input;
  // the recipient's time before any gift row, the order settling takes
  await lockPlusGiftTime(client, toId);
  const taken = await client.query<{ id: string }>(
    `SELECT id FROM plus_gifts WHERE buyer_id = $1 AND sku = $2 AND state = 'bag' ORDER BY created_at, id LIMIT 1 FOR UPDATE`,
    [fromId, gift.sku],
  );
  const id = taken.rows[0]?.id;
  if (!id) return null;
  const added = gift.days * DAY_MS;
  await client.query(
    `UPDATE plus_gifts SET state = 'given', gift_id = $2, recipient_id = $3, given_at = $4, banked_ms = $5 WHERE id = $1 AND state = 'bag'`,
    [id, giftId, toId, now, added],
  );
  await record(client, id, 'given', toId, added);
  await settlePlusGiftTime(client, toId, { now });
  return landingOf(client, id, now);
}

/** Where one gift stands on its recipient's membership now. */
async function landingOf(db: Executor, plusGiftId: string, now: Date): Promise<PlusGiftLanding | null> {
  const r = await db.query<{ sku: string; days: number; banked_ms: string; starts_at: Date | null; ends_at: Date | null }>(
    `SELECT sku, days, banked_ms, starts_at, ends_at FROM plus_gifts WHERE id = $1`,
    [plusGiftId],
  );
  const row = r.rows[0];
  const gift = row ? plusGiftForSku(row.sku) : null;
  if (!row || !gift) return null;
  return { gift: gift.id, days: row.days, state: timeState(row, now), startsAt: row.starts_at?.toISOString() ?? null, endsAt: row.ends_at?.toISOString() ?? null };
}

function timeState(row: { banked_ms: string; starts_at: Date | null }, now: Date): PlusGiftTimeState {
  if (Number(row.banked_ms) > 0 || !row.starts_at) return 'banked';
  return row.starts_at.getTime() > now.getTime() ? 'waiting' : 'running';
}

// ─────────────────────────────────────────────────────────────── refunded

/**
 * The store refunded or revoked the purchase of a Hevalo+ gift, inside the refund's transaction with its receipt held:
 * still in the bag, it leaves the bag; given, whatever of it is unused is taken back from its recipient, banked time
 * first, then the stretch still to come on their membership, never time already used, and the members' boxes it opened
 * give back their Zêr as far as the recipient's balance allows. Each is recorded; a gift already refunded changes
 * nothing. Says where the gift was, still in the bag or given, and the box Zêr already spent.
 */
export async function refundPlusGiftWithin(
  client: pg.PoolClient,
  wallet: WalletService,
  platform: IapPlatform,
  transactionId: string,
  now: Date = new Date(),
): Promise<{ state: 'bag' | 'given'; owed: number } | null> {
  const found = await client.query<{ id: string; buyer_id: string | null }>(`SELECT id, buyer_id FROM plus_gifts WHERE platform = $1 AND transaction_id = $2`, [
    platform,
    transactionId,
  ]);
  const ref = found.rows[0];
  if (!ref) return null;
  // The buyer's Zêr row and bag first, as a send from that bag takes them, so the two cannot cross: the gift is either
  // still in the bag here or already given, never moving while this looks.
  if (ref.buyer_id) {
    await lockZerRow(client, ref.buyer_id);
    await client.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [`gift-bag:${ref.buyer_id}`]);
  }
  const current = await client.query<{ state: string; recipient_id: string | null; sku: string; given_at: Date | null }>(
    `SELECT state, recipient_id, sku, given_at FROM plus_gifts WHERE id = $1`,
    [ref.id],
  );
  const gift = current.rows[0]!;
  if (gift.state === 'refunded') return null;
  let owed = 0;
  if (gift.state === 'bag') {
    await client.query(`SELECT 1 FROM plus_gifts WHERE id = $1 FOR UPDATE`, [ref.id]);
    if (ref.buyer_id) {
      await takeFromBagWithin(client, ref.buyer_id, gift.sku, 1);
      await record(client, ref.id, 'refunded', ref.buyer_id);
    }
  } else if (gift.recipient_id) {
    const taken = await settlePlusGiftTime(client, gift.recipient_id, { now, drop: ref.id });
    await record(client, ref.id, 'taken_back', gift.recipient_id, taken);
    // and the members' boxes that time opened, as a refunded plan's go back
    owed = (await takeBackBoxes(client, wallet, gift.recipient_id, gift.given_at ?? now, now)).owed;
  }
  await client.query(`UPDATE plus_gifts SET state = 'refunded', refunded_at = $2 WHERE id = $1`, [ref.id, now]);
  return { state: gift.state === 'bag' ? 'bag' : 'given', owed };
}

// ─────────────────────────────────────────────────────────────── seen

interface ReceivedRow extends SenderRow {
  gift_id: string | null;
  sku: string;
  days: number;
  given_at: Date;
  banked_ms: string;
  starts_at: Date | null;
  ends_at: Date | null;
}

/** The gifted Hevalo+ still to come on an account, for GET /me/plus. */
export async function plusGiftTime(db: Executor, userId: string, publicUrl: PublicUrl, now: Date = new Date()): Promise<PlusGiftTime> {
  const r = await askOften<ReceivedRow>(
    db,
    `SELECT p.gift_id, p.sku, p.days, p.given_at, p.banked_ms, p.starts_at, p.ends_at,
            ${SENDER_COLUMNS}, COALESCE(${giftSenderShownSql('s', '$1::uuid', 'true')}, false) AS sender_shown
       FROM plus_gifts p
       LEFT JOIN gifts g ON g.id = p.gift_id
       LEFT JOIN users s ON s.id = g.from_user_id
      WHERE p.recipient_id = $1 AND p.state = 'given' AND (p.banked_ms > 0 OR p.ends_at > $2)
      ORDER BY p.given_at, p.id`,
    [userId, now],
  );
  let banked = 0;
  let runningUntil: number | null = null;
  const gifts: PlusGiftReceived[] = [];
  for (const row of r.rows) {
    const gift = plusGiftForSku(row.sku);
    if (!gift) continue;
    const state = timeState(row, now);
    const bankedMs = Number(row.banked_ms);
    banked += bankedMs;
    const leftMs = state === 'banked' ? bankedMs : row.ends_at!.getTime() - Math.max(row.starts_at!.getTime(), now.getTime());
    if (row.ends_at) runningUntil = Math.max(runningUntil ?? 0, row.ends_at.getTime());
    gifts.push({
      giftId: row.gift_id,
      gift: gift.id,
      days: row.days,
      from: toSender(row, publicUrl),
      givenAt: row.given_at.toISOString(),
      state,
      startsAt: row.starts_at?.toISOString() ?? null,
      endsAt: row.ends_at?.toISOString() ?? null,
      daysLeft: Math.ceil(leftMs / DAY_MS),
    });
  }
  return { bankedDays: Math.ceil(banked / DAY_MS), runningUntil: runningUntil === null ? null : new Date(runningUntil).toISOString(), gifts };
}

/**
 * What the gift sheet says about Hevalo+ for one send: the Hevalo+ gifts in the sender's bag, and why none can go now.
 * Read without locks; the send decides again under them. Null when the bag holds none, unless the sender may be told
 * where Hevalo+ gifts are bought (`buyable`: a known adult while Hevalo+ is on sale), who is given the offer with an
 * empty bag, so the sheet knows whether one bought could go to this friend.
 */
export async function plusGiftOffer(
  db: Executor,
  fromId: string,
  toIds: readonly string[],
  onPost: boolean,
  bag: readonly BagEntry[],
  now: Date = new Date(),
  buyable = false,
): Promise<{ bag: BagEntry[]; hold: PlusGiftHold | null; fits: PlusGiftId[]; leftToday: number } | null> {
  const held = bag.filter((b) => plusGiftForSku(b.sku));
  if (held.length === 0 && !buyable) return null;
  const today = await db.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM gifts WHERE from_user_id = $1 AND sku = ANY($2::text[]) AND created_at >= ${UTC_DAY_START}`,
    [fromId, PLUS_SKUS],
  );
  const leftToday = Math.max(0, PLUS_GIFTS_PER_DAY - (today.rows[0]?.n ?? 0));
  const answer = (hold: PlusGiftHold | null, fits: PlusGiftId[] = []) => ({ bag: held, hold, fits: hold ? [] : fits, leftToday });
  if (toIds.length !== 1 || onPost) return answer('one_person');
  const refusal = await plusGiftRefusal(db, fromId, toIds[0]!, now);
  if (refusal) return answer(refusal);
  const ahead = await giftedTimeAhead(db, toIds[0]!, now);
  const fits = PLUS_GIFTS.filter((g) => ahead + g.days * DAY_MS <= PLUS_GIFT_MAX_DAYS * DAY_MS).map((g) => g.id);
  return answer(fits.length === 0 ? 'full' : null, fits);
}
