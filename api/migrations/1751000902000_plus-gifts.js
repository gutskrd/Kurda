/**
 * Hevalo+ as a gift (shared PLUS_GIFTS): bought in the phone app as a store purchase of its own, never with Zêr. One
 * store transaction makes one gift, ever (`plus_gifts`, unique per transaction), which lands in the buyer's gift bag
 * and is given from there; on the recipient it is time banked while a renewing plan covers them, or laid on
 * `users.premium_until` (api/src/plus/gift-time.ts). `plus_gift_events` is the append-only record of each gift: bought,
 * given with the time it added and to whom, taken back on a refund. The two gifts are catalogue rows of a category
 * nothing sells for Zêr, so the bag and the gift records can name them; a purchase lands in the bag as source 'plus',
 * outside the five gifts earned a day.
 */

const GIFTS = [
  ['plus-gift-month', 'Hevalo+ · Mehek', 0],
  ['plus-gift-year', 'Hevalo+ · Salek', 1],
];

const BAG_SOURCES_BEFORE = "('daily', 'streak', 'win', 'podium', 'harvest', 'bundle')";
const BAG_SOURCES = "('daily', 'streak', 'win', 'podium', 'harvest', 'bundle', 'plus')";

export const up = (pgm) => {
  for (const [sku, name, order] of GIFTS) {
    pgm.sql(
      `INSERT INTO shop_items (sku, name, category, currency, price, is_unique, active, in_stock, asset_key, display_order)
       VALUES ('${sku}', '${name}', 'plus_gift', 'zer', 0, false, true, true, NULL, ${order})
       ON CONFLICT (sku) DO UPDATE SET active = true, in_stock = true, retired_at = NULL WHERE shop_items.category = 'plus_gift'`,
    );
  }

  pgm.dropConstraint('gift_bag_grants', 'gift_bag_grants_source_check');
  pgm.addConstraint('gift_bag_grants', 'gift_bag_grants_source_check', { check: `source IN ${BAG_SOURCES}` });

  pgm.createTable('plus_gifts', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    /** who bought it; null once their account is gone, while the gift stays with whoever was given it */
    buyer_id: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    platform: { type: 'text', notNull: true, check: "platform IN ('apple', 'google')" },
    transaction_id: { type: 'text', notNull: true },
    product_id: { type: 'text', notNull: true },
    sku: { type: 'text', notNull: true, references: 'shop_items' },
    days: { type: 'integer', notNull: true, check: 'days > 0' },
    state: { type: 'text', notNull: true, default: 'bag', check: "state IN ('bag', 'given', 'refunded')" },
    gift_id: { type: 'uuid', references: 'gifts', onDelete: 'SET NULL' },
    recipient_id: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    given_at: { type: 'timestamptz' },
    /** time given and not yet laid on the recipient's membership, kept while a renewing plan covers them */
    banked_ms: { type: 'bigint', notNull: true, default: 0, check: 'banked_ms >= 0' },
    /** time that ran before it went back into the bank */
    used_ms: { type: 'bigint', notNull: true, default: 0, check: 'used_ms >= 0' },
    /** time taken back from the recipient on a refund */
    taken_back_ms: { type: 'bigint', notNull: true, default: 0, check: 'taken_back_ms >= 0' },
    /** the stretch of the recipient's membership it covers now, and their premium_until just before it was laid */
    starts_at: { type: 'timestamptz' },
    ends_at: { type: 'timestamptz' },
    prior_until: { type: 'timestamptz' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    refunded_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('plus_gifts', 'plus_gifts_one_per_transaction', { unique: ['platform', 'transaction_id'] });
  pgm.addConstraint('plus_gifts', 'plus_gifts_stretch', { check: '(starts_at IS NULL) = (ends_at IS NULL) AND (ends_at IS NULL OR ends_at > starts_at)' });
  pgm.addConstraint('plus_gifts', 'plus_gifts_given_once', { check: "(state = 'bag') = (given_at IS NULL AND recipient_id IS NULL) OR state = 'refunded'" });
  pgm.createIndex('plus_gifts', ['recipient_id'], { name: 'plus_gifts_recipient_idx', where: "state = 'given'" });
  pgm.createIndex('plus_gifts', ['buyer_id', 'sku', 'created_at'], { name: 'plus_gifts_in_bag_idx', where: "state = 'bag'" });
  pgm.createIndex('plus_gifts', ['gift_id']);

  pgm.createTable('plus_gift_events', {
    id: { type: 'bigserial', primaryKey: true },
    plus_gift_id: { type: 'uuid', notNull: true, references: 'plus_gifts' },
    kind: { type: 'text', notNull: true, check: "kind IN ('bought', 'given', 'taken_back', 'refunded')" },
    /** whose bag or membership it changed: the buyer for 'bought' and a refund from the bag, the recipient otherwise */
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    /** the time it added to the recipient, or took back from them */
    ms: { type: 'bigint', notNull: true, default: 0, check: 'ms >= 0' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createIndex('plus_gift_events', ['plus_gift_id']);
  pgm.createIndex('plus_gift_events', ['user_id']);
  // Append-only: nothing changes a row, and a row goes only with its account's user row.
  pgm.sql(`
    CREATE FUNCTION plus_gift_events_guard() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF NOT EXISTS (SELECT 1 FROM users u WHERE u.id = OLD.user_id) THEN
          RETURN OLD;
        END IF;
      END IF;
      RAISE EXCEPTION 'plus_gift_events is append-only';
    END;
    $$`);
  pgm.sql(`CREATE TRIGGER plus_gift_events_guard BEFORE UPDATE OR DELETE ON plus_gift_events FOR EACH ROW EXECUTE FUNCTION plus_gift_events_guard()`);
  pgm.sql(`CREATE TRIGGER plus_gift_events_no_truncate BEFORE TRUNCATE ON plus_gift_events FOR EACH STATEMENT EXECUTE FUNCTION plus_gift_events_guard()`);
};

/**
 * Takes the gifts away again. Gifted time already laid on a membership stays there, as a grant would; the catalogue rows
 * stay retired wherever a gift record still names them.
 */
export const down = (pgm) => {
  pgm.dropTable('plus_gift_events');
  pgm.sql(`DROP FUNCTION plus_gift_events_guard()`);
  pgm.dropTable('plus_gifts');
  pgm.sql(`SET LOCAL kurda.gift_bag_erase = 'on'`);
  pgm.sql(`DELETE FROM gift_bag_grants WHERE source = 'plus'`);
  pgm.dropConstraint('gift_bag_grants', 'gift_bag_grants_source_check');
  pgm.addConstraint('gift_bag_grants', 'gift_bag_grants_source_check', { check: `source IN ${BAG_SOURCES_BEFORE}` });
  pgm.sql(`DELETE FROM gift_bag WHERE sku IN ('plus-gift-month', 'plus-gift-year')`);
  pgm.sql(`
    DELETE FROM shop_items s WHERE s.category = 'plus_gift'
       AND NOT EXISTS (SELECT 1 FROM gifts g WHERE g.sku = s.sku)
       AND NOT EXISTS (SELECT 1 FROM user_entitlements e WHERE e.sku = s.sku)`);
  pgm.sql(`UPDATE shop_items SET active = false, in_stock = false, retired_at = now() WHERE category = 'plus_gift'`);
};
