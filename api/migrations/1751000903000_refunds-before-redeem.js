/**
 * A store refund that arrives before its purchase was redeemed: the app was offline, or kept from the server on purpose
 * while the refund was asked for. There was no receipt to mark, so the refund was dropped and the purchase could still
 * be redeemed for Zêr afterwards. Such a refund is kept here, and a purchase named in it is refused (iap/service.ts).
 */

export const up = (pgm) => {
  pgm.createTable('iap_unredeemed_refunds', {
    platform: { type: 'text', notNull: true, check: "platform IN ('apple','google')" },
    transaction_id: { type: 'text', notNull: true },
    refunded_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('iap_unredeemed_refunds', 'iap_unredeemed_refunds_pkey', { primaryKey: ['platform', 'transaction_id'] });
};

export const down = (pgm) => {
  pgm.dropTable('iap_unredeemed_refunds');
};
