/**
 * The royal set (shared plus.ts `PLUS_ONLY_SKUS`) comes off when membership ends. Every read already hides it from that
 * moment (access.ts `wornSql`, `hasAccess`); this takes it off the account too, and puts back what each slot wore before
 * the royal piece went on, if that is still the person's own. `users.royal_worn_over` holds that, by slot.
 */
import type pg from 'pg';
import { PLUS_ONLY_SKUS } from '@kurda/shared';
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
