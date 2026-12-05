/**
 * No background is free any more: a profile wears none until one is bought, and shows the app's own colour. The three
 * that shipped free go on sale on the background ladder's first step (shared `PRICE_LADDER`), and like every other
 * background a Hevalo+ member wears them while they are on sale. Whoever already took one keeps it: what is owned stays
 * owned. A row is moved only while it is still free, so a price an admin set is left as they set it, and each move is
 * recorded in `shop_repricing` so `down` puts back exactly what was there.
 *
 * The data is frozen here rather than read from api/content/cosmetics.json, so this migration keeps meaning what it
 * meant (api/src/cosmetics/catalogue.test.ts checks the two agree today).
 */

/** [sku, its price now] */
export const ONCE_FREE = [
  ['bg-made-hevalo', 120],
  ['bg-made-berbang', 120],
  ['bg-made-zozan', 120],
];

export const up = async (pgm) => {
  for (const [sku, price] of ONCE_FREE) {
    await pgm.db.query(
      `WITH moved AS (
         UPDATE shop_items SET price = $2, premium_only = true
          WHERE sku = $1 AND price = 0 AND currency = 'zer'
          RETURNING sku)
       INSERT INTO shop_repricing (sku, before, after) SELECT sku, 0, $2 FROM moved`,
      [sku, price],
    );
  }
};

/** Free again, but only where the price is still the one set here. */
export const down = async (pgm) => {
  const skus = ONCE_FREE.map(([sku]) => sku);
  await pgm.db.query(
    `UPDATE shop_items s SET price = 0, premium_only = false
       FROM shop_repricing r
      WHERE r.sku = s.sku AND s.sku = ANY($1) AND r.before = 0 AND s.price = r.after`,
    [skus],
  );
  await pgm.db.query(`DELETE FROM shop_repricing WHERE sku = ANY($1) AND before = 0`, [skus]);
};
