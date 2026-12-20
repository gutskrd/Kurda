/**
 * The Kurdish tag is sold under a Kurmancî name like every other shop item, so it no longer shows an English name in
 * every language. It keeps its SKU, price and description. A row an admin has renamed by hand is left as it is.
 */

const SKU = 'tag_kurdish';
const BEFORE = 'Kurdish Tag';
const AFTER = 'Nîşana Kurdî';

async function rename(pgm, from, to) {
  await pgm.db.query(`UPDATE shop_items SET name = $3 WHERE sku = $1 AND name = $2`, [SKU, from, to]);
}

export const up = async (pgm) => {
  await rename(pgm, BEFORE, AFTER);
};

export const down = async (pgm) => {
  await rename(pgm, AFTER, BEFORE);
};
