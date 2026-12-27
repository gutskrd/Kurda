/**
 * The members' royal set with the crown at the head of its ring: the ring takes the crown's name, and the crown icon and
 * the gold tag, which would say again what the ring and the member's badge say, leave the set. Their rows are retired
 * rather than deleted, with a fixed time, so `down` puts back only what this retired. Whoever wears one gets back what
 * they wore under it, if that is still theirs. A name or description an admin has changed is kept.
 */

const RETIRED_HERE = "TIMESTAMPTZ '2026-12-27 00:00:00+00'";
const RING = { name: ['Xeleka Zimrûtê', 'Xeleka Tacê'], description: ['Emerald ring', 'Crown ring'] };

const LEAVING = { icon: 'icon-plus-tac', tag: 'tag-plus' };

const rename = (pgm, from, to) => {
  for (const [column, words] of Object.entries(RING)) {
    pgm.sql(`UPDATE shop_items SET ${column} = '${words[to]}' WHERE sku = 'frame-plus-tac' AND ${column} = '${words[from]}'`);
  }
};

export const up = (pgm) => {
  rename(pgm, 0, 1);
  for (const [slot, sku] of Object.entries(LEAVING)) {
    pgm.sql(`UPDATE shop_items SET active = false, retired_at = ${RETIRED_HERE} WHERE sku = '${sku}' AND retired_at IS NULL`);
    pgm.sql(`UPDATE users u
                SET equipped_${slot}_sku = (SELECT e.sku FROM user_entitlements e WHERE e.user_id = u.id AND e.sku = u.royal_worn_over->>'${slot}'),
                    royal_worn_over = nullif(u.royal_worn_over - '${slot}', '{}'::jsonb)
              WHERE u.equipped_${slot}_sku = '${sku}'`);
  }
};

export const down = (pgm) => {
  rename(pgm, 1, 0);
  for (const sku of Object.values(LEAVING)) {
    pgm.sql(`UPDATE shop_items SET active = true, retired_at = NULL WHERE sku = '${sku}' AND retired_at = ${RETIRED_HERE}`);
  }
};
