/**
 * The phone checkout. `plus_subscriptions` keeps each store subscription to Hevalo+ as the store last confirmed it,
 * one row per subscription (the App Store's original transaction, or the Play purchase token), so renewals, refunds
 * and lapses move one row. `users.plus_store_until` is the end of an account's own access from them, apart from
 * `premium_until`, which the team's grants keep. `iap_account_tokens` gives each buyer the token their purchases carry
 * at the store, which ties a purchase to the account that started it. The Zêr packs are listed for both stores at the
 * Zêr each lands, its bonus included.
 */

const PACKS = [
  ['app.hevalo.zer.100', 100],
  ['app.hevalo.zer.500', 500],
  ['app.hevalo.zer.1100', 1100],
  ['app.hevalo.zer.2400', 2400],
  ['app.hevalo.zer.6500', 6500],
];

export const up = (pgm) => {
  pgm.createTable('plus_subscriptions', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    platform: { type: 'text', notNull: true },
    subscription_key: { type: 'text', notNull: true },
    product_id: { type: 'text', notNull: true },
    plan: { type: 'text', notNull: true },
    environment: { type: 'text', notNull: true, default: 'production' },
    state: { type: 'text', notNull: true },
    auto_renews: { type: 'boolean', notNull: true, default: false },
    expires_at: { type: 'timestamptz' },
    latest_transaction_id: { type: 'text' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('plus_subscriptions', 'plus_subscriptions_key_unique', { unique: ['platform', 'subscription_key'] });
  pgm.addConstraint('plus_subscriptions', 'plus_subscriptions_platform_check', { check: "platform IN ('apple','google')" });
  pgm.addConstraint('plus_subscriptions', 'plus_subscriptions_plan_check', { check: "plan IN ('yearly','monthly','family')" });
  pgm.addConstraint('plus_subscriptions', 'plus_subscriptions_env_check', { check: "environment IN ('sandbox','production')" });
  pgm.addConstraint('plus_subscriptions', 'plus_subscriptions_state_check', {
    check: "state IN ('active','grace','canceled','on_hold','expired','revoked','pending')",
  });
  pgm.createIndex('plus_subscriptions', 'user_id');
  // the sweep that asks the stores again about subscriptions at their end
  pgm.createIndex('plus_subscriptions', 'expires_at', { name: 'plus_subscriptions_due_idx', where: "state IN ('active','grace','canceled','on_hold','pending')" });

  pgm.addColumn('users', { plus_store_until: { type: 'timestamptz' } });

  pgm.createTable('iap_account_tokens', {
    user_id: { type: 'uuid', primaryKey: true, references: 'users', onDelete: 'CASCADE' },
    token: { type: 'uuid', notNull: true, unique: true, default: pgm.func('gen_random_uuid()') },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  for (const platform of ['apple', 'google']) {
    for (const [productId, zer] of PACKS) {
      pgm.sql(`INSERT INTO zer_packs (platform, product_id, zer, active) VALUES ('${platform}', '${productId}', ${zer}, true) ON CONFLICT DO NOTHING`);
    }
  }
};

/** The packs go only where nothing was ever bought with them, so every receipt keeps the pack it names. */
export const down = (pgm) => {
  pgm.sql(`
    DELETE FROM zer_packs p WHERE p.product_id LIKE 'app.hevalo.zer.%'
       AND NOT EXISTS (SELECT 1 FROM iap_receipts r WHERE r.platform = p.platform AND r.product_id = p.product_id)`);
  pgm.dropTable('iap_account_tokens');
  pgm.dropColumn('users', 'plus_store_until');
  pgm.dropTable('plus_subscriptions');
};
