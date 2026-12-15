/**
 * Billing reminders for Hevalo+ (src/iap/reminders.ts). Each store subscription keeps the end of the period its member
 * was last reminded of, so a free week ending or a yearly plan renewing is told once; a renewal moves `expires_at`, so
 * the next period is told again.
 */

export const up = (pgm) => {
  pgm.addColumn('plus_subscriptions', { reminded_expires_at: { type: 'timestamptz' } });
};

export const down = (pgm) => {
  pgm.dropColumn('plus_subscriptions', 'reminded_expires_at');
};
