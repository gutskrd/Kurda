/**
 * Store receipts are deleted seven years after the purchase (api/src/gdpr/retention.ts), and a receipt is what stops a
 * store transaction from being redeemed twice. Each deleted one leaves its transaction here, hashed and with no
 * account, so a purchase that old is still refused if it is ever sent again (api/src/iap/locks.ts).
 */

export const up = (pgm) => {
  pgm.createTable('iap_retired_transactions', {
    platform: { type: 'text', notNull: true, check: "platform IN ('apple','google')" },
    // hex SHA-256 of the store's transaction id
    transaction_hash: { type: 'text', notNull: true },
    retired_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('iap_retired_transactions', 'iap_retired_transactions_pkey', { primaryKey: ['platform', 'transaction_hash'] });
};

export const down = (pgm) => {
  pgm.dropTable('iap_retired_transactions');
};
