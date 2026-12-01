import { SUBSCRIPTION_ACCESS_STATES } from '@kurda/shared';

/** The subscription states that give Hevalo+, as an SQL list; literals from shared, never input. */
export const ACCESS_STATES_SQL = SUBSCRIPTION_ACCESS_STATES.map((s) => `'${s}'`).join(', ');

/**
 * SQL: when the family plan bought by the user behind `ownerExpr` (a column or placeholder) ends, by their store
 * subscriptions; NULL without one. What a family they own is a member until, on every change and when they start one.
 */
export function familyPlanUntilSql(ownerExpr: string): string {
  return `(SELECT max(fs.expires_at) FROM plus_subscriptions fs
     WHERE fs.user_id = ${ownerExpr} AND fs.plan = 'family' AND fs.state IN (${ACCESS_STATES_SQL}))`;
}
