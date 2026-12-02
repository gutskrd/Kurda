/**
 * The gifts in a person's data export: what they gave and what they were given, each with the other person named as the
 * export names people elsewhere (username and display name), or null for an account since closed. A gift received
 * carries no price, as a present shows none; a gift given carries what was paid and how. Hevalo+ bought as a gift is
 * listed besides with what became of each: still in the bag, given and how much time it added, or refunded and what was
 * taken back. A gift received says how many of it were sold back in the gift vault; the sales are in the vault's own part
 * of the export (vault/gdpr.ts).
 */
import type pg from 'pg';

type Executor = Pick<pg.Pool, 'query'>;

interface Person {
  username: string;
  displayName: string | null;
}

const person = (username: string | null, displayName: string | null): Person | null => (username ? { username, displayName } : null);

interface GiftRow {
  sku: string;
  item: string;
  quantity: number;
  at: Date;
  opened_at: Date | null;
  on_post: boolean;
  username: string | null;
  display_name: string | null;
}

interface PlusRow {
  product_id: string;
  days: number;
  state: string;
  created_at: Date;
  given_at: Date | null;
  refunded_at: Date | null;
  starts_at: Date | null;
  ends_at: Date | null;
  banked_ms: string;
  taken_back_ms: string;
  username: string | null;
  display_name: string | null;
}

const days = (ms: string): number => Math.round((Number(ms) / 86_400_000) * 100) / 100;

export async function exportGifts(db: Executor, userId: string): Promise<{ given: unknown[]; received: unknown[]; plus: { bought: unknown[]; received: unknown[] } }> {
  const given = await db.query<GiftRow & { price: number; paid_with: string }>(
    `SELECT g.sku, i.name AS item, g.price, g.quantity, g.paid_with, g.created_at AS at, g.opened_at, g.post_id IS NOT NULL AS on_post,
            CASE WHEN u.deleted_at IS NULL THEN u.username END AS username, CASE WHEN u.deleted_at IS NULL THEN u.display_name END AS display_name
       FROM gifts g JOIN shop_items i ON i.sku = g.sku JOIN users u ON u.id = g.to_user_id
      WHERE g.from_user_id = $1 ORDER BY g.created_at`,
    [userId],
  );
  const received = await db.query<GiftRow & { sold: number }>(
    `SELECT g.sku, i.name AS item, g.quantity, g.sold, g.created_at AS at, g.opened_at, g.post_id IS NOT NULL AS on_post,
            CASE WHEN s.deleted_at IS NULL THEN s.username END AS username, CASE WHEN s.deleted_at IS NULL THEN s.display_name END AS display_name
       FROM gifts g JOIN shop_items i ON i.sku = g.sku LEFT JOIN users s ON s.id = g.from_user_id
      WHERE g.to_user_id = $1 ORDER BY g.created_at`,
    [userId],
  );
  const bought = await db.query<PlusRow>(
    `SELECT p.product_id, p.days, p.state, p.created_at, p.given_at, p.refunded_at, p.starts_at, p.ends_at, p.banked_ms, p.taken_back_ms,
            CASE WHEN u.deleted_at IS NULL THEN u.username END AS username, CASE WHEN u.deleted_at IS NULL THEN u.display_name END AS display_name
       FROM plus_gifts p LEFT JOIN users u ON u.id = p.recipient_id
      WHERE p.buyer_id = $1 ORDER BY p.created_at`,
    [userId],
  );
  const plusReceived = await db.query<PlusRow>(
    `SELECT p.product_id, p.days, p.state, p.created_at, p.given_at, p.refunded_at, p.starts_at, p.ends_at, p.banked_ms, p.taken_back_ms,
            CASE WHEN b.deleted_at IS NULL THEN b.username END AS username, CASE WHEN b.deleted_at IS NULL THEN b.display_name END AS display_name
       FROM plus_gifts p LEFT JOIN users b ON b.id = p.buyer_id
      WHERE p.recipient_id = $1 ORDER BY p.given_at`,
    [userId],
  );
  return {
    plus: {
      bought: bought.rows.map((r) => ({
        product: r.product_id,
        days: r.days,
        state: r.state,
        boughtAt: r.created_at,
        to: r.given_at ? person(r.username, r.display_name) : null,
        givenAt: r.given_at,
        refundedAt: r.refunded_at,
      })),
      received: plusReceived.rows.map((r) => ({
        product: r.product_id,
        days: r.days,
        from: person(r.username, r.display_name),
        receivedAt: r.given_at,
        state: r.state,
        bankedDays: days(r.banked_ms),
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        takenBackDays: days(r.taken_back_ms),
        refundedAt: r.refunded_at,
      })),
    },
    given: given.rows.map((r) => ({
      sku: r.sku,
      item: r.item,
      quantity: r.quantity,
      zer: r.price * r.quantity,
      paidWith: r.paid_with,
      to: person(r.username, r.display_name),
      onPost: r.on_post,
      givenAt: r.at,
      openedAt: r.opened_at,
    })),
    received: received.rows.map((r) => ({
      sku: r.sku,
      item: r.item,
      quantity: r.quantity,
      soldInVault: r.sold,
      from: person(r.username, r.display_name),
      onPost: r.on_post,
      receivedAt: r.at,
      openedAt: r.opened_at,
    })),
  };
}
