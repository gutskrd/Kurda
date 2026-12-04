/**
 * Hevalo+ can be bought six months at a time (`halfyear`, @kurda/shared plus.ts), so a store subscription may now be on
 * that plan too.
 */

export const up = (pgm) => {
  pgm.dropConstraint('plus_subscriptions', 'plus_subscriptions_plan_check');
  pgm.addConstraint('plus_subscriptions', 'plus_subscriptions_plan_check', { check: "plan IN ('yearly','halfyear','monthly','family')" });
};

// The old rule cannot hold six-month subscriptions, so going back fails while any is kept rather than lose them.
export const down = (pgm) => {
  pgm.dropConstraint('plus_subscriptions', 'plus_subscriptions_plan_check');
  pgm.addConstraint('plus_subscriptions', 'plus_subscriptions_plan_check', { check: "plan IN ('yearly','monthly','family')" });
};
