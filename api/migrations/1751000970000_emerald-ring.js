/**
 * The members' ring (1751000950000) wears a great emerald at its head now, not a crown, so its name follows: Xeleka
 * Zimrûtê, the emerald ring. A name or description an admin has changed is kept.
 */

export const up = (pgm) => {
  pgm.sql(`UPDATE shop_items SET name = 'Xeleka Zimrûtê' WHERE sku = 'frame-plus-tac' AND name = 'Xeleka Tacê'`);
  pgm.sql(`UPDATE shop_items SET description = 'Emerald ring' WHERE sku = 'frame-plus-tac' AND description = 'Crown ring'`);
};

export const down = (pgm) => {
  pgm.sql(`UPDATE shop_items SET name = 'Xeleka Tacê' WHERE sku = 'frame-plus-tac' AND name = 'Xeleka Zimrûtê'`);
  pgm.sql(`UPDATE shop_items SET description = 'Crown ring' WHERE sku = 'frame-plus-tac' AND description = 'Emerald ring'`);
};
