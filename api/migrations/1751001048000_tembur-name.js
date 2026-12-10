/**
 * The long-necked lute is called by its Kurdish name, the tembûr, wherever the shop names it: the premium icon and the
 * withdrawn icon that wears the same art, the sticker the gifts retired, and the gift.
 *
 * Like the renames before it (1751000743000), each item keeps its SKU, its file and its price, and a row an admin has
 * renamed by hand is left as it is.
 */

/** Each renamed piece by its art: its [name, description] before and after. The sticker was sold with no description. */
export const RENAMED = [
  { assetKey: 'icons/made-09-saz.png', from: ['Saz', 'Saz'], to: ['Tembûr', 'Tembûr'] },
  { assetKey: 'icons/made-09-saz.png', from: ['Saz', null], to: ['Tembûr', null] },
];

/** The gift has no art of its own in the shop, so it goes by its SKU. */
const GIFT = 'gift-saz';

async function rename(pgm, assetKey, [fromName, fromDescription], [toName, toDescription]) {
  await pgm.db.query(
    `UPDATE shop_items SET name = $2, description = $3
      WHERE asset_key = $1 AND name = $4 AND description IS NOT DISTINCT FROM $5`,
    [assetKey, toName, toDescription, fromName, fromDescription],
  );
}

export const up = async (pgm) => {
  for (const r of RENAMED) await rename(pgm, r.assetKey, r.from, r.to);
  await pgm.db.query(`UPDATE shop_items SET name = 'Tembûr' WHERE sku = $1 AND name = 'Saz'`, [GIFT]);
};

export const down = async (pgm) => {
  for (const r of RENAMED) await rename(pgm, r.assetKey, r.to, r.from);
  await pgm.db.query(`UPDATE shop_items SET name = 'Saz' WHERE sku = $1 AND name = 'Tembûr'`, [GIFT]);
};
