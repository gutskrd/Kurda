/**
 * Two icons come off sale for good, the kiwi and the tembûr, and the moon's icon is the full moon. The two are retired
 * rather than deleted, so those who own one keep it and its picture; the retirement carries a fixed time, so `down` puts
 * back on sale only what this retired. A moon an admin has described by hand is left as it is.
 */

const RETIRED_HERE = "TIMESTAMPTZ '2026-12-27 18:00:00+00'";
export const OFF_SALE = ['icon-made-kiwi', 'icon-made-saz'];
const SKUS = OFF_SALE.map((sku) => `'${sku}'`).join(', ');

/** The renamed piece by its art, for the icon on sale and the withdrawn ones wearing the same picture: its [name, description] before and after. */
export const RENAMED = [{ assetKey: 'icons/made-14-heyv.png', from: ['Heyv', 'Crescent moon'], to: ['Heyv', 'Full moon'] }];

const describe = (pgm, before, after) => {
  for (const r of RENAMED) {
    pgm.sql(`UPDATE shop_items SET description = '${r[after][1]}' WHERE asset_key = '${r.assetKey}' AND name = '${r[before][0]}' AND description = '${r[before][1]}'`);
  }
};

export const up = (pgm) => {
  pgm.sql(`UPDATE shop_items SET active = false, in_stock = false, retired_at = ${RETIRED_HERE} WHERE sku IN (${SKUS}) AND retired_at IS NULL`);
  describe(pgm, 'from', 'to');
};

export const down = (pgm) => {
  describe(pgm, 'to', 'from');
  pgm.sql(`UPDATE shop_items SET active = true, in_stock = true, retired_at = NULL WHERE sku IN (${SKUS}) AND retired_at = ${RETIRED_HERE}`);
};
