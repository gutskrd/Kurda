/**
 * The royal set (shared plus.ts `PLUS_ONLY_SKUS`) and the golden pen pal bird come off when membership ends. Every read
 * already hides them from that moment (access.ts `wornSql`, `hasAccess`; letters/service.ts `BIRD_SQL`); this takes them
 * off the account too, and puts back what was worn before, if that is still the person's own. `users.royal_worn_over`
 * holds that by slot, and `letter_birds.bird_before` the bird under the golden one.
 */
import type pg from 'pg';
import { LETTER_BIRD_GOLD, PLUS_ONLY_SKUS } from '@kurda/shared';
import { premiumUntilSql } from './access.js';

export type RoyalSlot = 'background' | 'icon' | 'frame' | 'tag';

const COLUMNS: Record<RoyalSlot, string> = {
  background: 'equipped_background_sku',
  icon: 'equipped_icon_sku',
  frame: 'equipped_frame_sku',
  tag: 'equipped_tag_sku',
};

const ROYAL = PLUS_ONLY_SKUS.map((sku) => `'${sku}'`).join(', ');

/**
 * SQL for `royal_worn_over` as a slot is set: a royal piece put on over something else remembers it (a royal piece
 * changed for another keeps the first memory), and anything else forgets the slot.
 */
export function wornOverSql(slot: RoyalSlot, royal: boolean): string {
  const column = COLUMNS[slot];
  if (!royal) return `nullif(coalesce(royal_worn_over, '{}'::jsonb) - '${slot}', '{}'::jsonb)`;
  return `CASE WHEN ${column} IN (${ROYAL}) THEN royal_worn_over
               ELSE coalesce(royal_worn_over, '{}'::jsonb) || jsonb_build_object('${slot}', ${column}) END`;
}

/** Takes the royal set off everyone no longer a member; how many people it took it off. */
export async function takeOffRoyalSet(pool: pg.Pool): Promise<number> {
  const slots = Object.entries(COLUMNS) as Array<[RoyalSlot, string]>;
  // what the slot wore before, only while it is still theirs; a piece membership lent them has ended with it
  const back = (slot: RoyalSlot) =>
    `(SELECT e.sku FROM user_entitlements e WHERE e.user_id = u.id AND e.sku = u.royal_worn_over->>'${slot}')`;
  const res = await pool.query(
    `UPDATE users u
        SET ${slots.map(([slot, c]) => `${c} = CASE WHEN u.${c} IN (${ROYAL}) THEN ${back(slot)} ELSE u.${c} END`).join(',\n            ')},
            royal_worn_over = NULL
      WHERE (${slots.map(([, c]) => `u.${c} IN (${ROYAL})`).join(' OR ')})
        AND NOT coalesce(${premiumUntilSql('u')} > now(), false)`,
  );
  return res.rowCount ?? 0;
}

/**
 * Takes the golden bird off everyone no longer a member, back to the bird under it; when it was the first bird they
 * chose, the choice is undone, so their first bird is free again. How many people it took it off.
 */
export async function takeOffGoldenBird(pool: pg.Pool): Promise<number> {
  const lapsed = `lb.bird = ${LETTER_BIRD_GOLD} AND u.id = lb.user_id AND NOT coalesce(${premiumUntilSql('u')} > now(), false)`;
  const back = await pool.query(`UPDATE letter_birds lb SET bird = lb.bird_before, bird_before = NULL, updated_at = now() FROM users u WHERE lb.bird_before IS NOT NULL AND ${lapsed}`);
  const undone = await pool.query(`DELETE FROM letter_birds lb USING users u WHERE lb.bird_before IS NULL AND ${lapsed}`);
  return (back.rowCount ?? 0) + (undone.rowCount ?? 0);
}
