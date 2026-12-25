/**
 * Twelve wide paintings of the garden's postcards go on sale as profile backgrounds (painted by
 * scripts/cosmetic-art/postcard-backgrounds.mjs). The postcards themselves are not sold: they come by learning. Like
 * every made background they are bought with Zêr, or with gems at these prices, and lent to members (`premium_only`).
 *
 * They come first in the shop, so every other background moves twelve places down, in the order it had. On a row that
 * already exists only the presentation is refreshed (name, description, art, order), so an admin's price and
 * availability stand. Down takes them off whoever wears them, out of what people own and out of the shop; what was paid
 * for them is not handed back by a migration.
 *
 * The data is frozen here rather than read from api/content/cosmetics.json, so this migration keeps meaning what it
 * meant (api/src/cosmetics/catalogue.test.ts checks the two agree today).
 */

/** [sku, name, description, assetKey, price, displayOrder] */
export const BACKGROUNDS = [
  ['bg-card-keleha-hewlere', 'Keleha Hewlêrê', 'The citadel of Hewlêr', 'backgrounds/card-keleha-hewlere.webp', 200, 0],
  ['bg-card-pira-delal', 'Pira Delal', 'The Delal bridge', 'backgrounds/card-pira-delal.webp', 200, 1],
  ['bg-card-hewraman', 'Hewraman', 'Winter evening in Hewraman', 'backgrounds/card-hewraman.webp', 200, 2],
  ['bg-card-newroza-akre', 'Newroza Akrê', 'Newroz torches in Akrê', 'backgrounds/card-newroza-akre.webp', 200, 3],
  ['bg-card-kone-res', 'Konê Reş', 'The black tent', 'backgrounds/card-kone-res.webp', 200, 4],
  ['bg-card-merga-nergizan', 'Mêrga Nêrgizan', 'Narcissus meadow', 'backgrounds/card-merga-nergizan.webp', 150, 5],
  ['bg-card-zebesen-amede', 'Zebeşên Amedê', 'Watermelons of Amed', 'backgrounds/card-zebesen-amede.webp', 150, 6],
  ['bg-card-peze-zozanan', 'Pezê Zozanan', 'Sheep on the high pastures', 'backgrounds/card-peze-zozanan.webp', 150, 7],
  ['bg-card-zeytunen-efrine', 'Zeytûnên Efrînê', 'Olive groves of Efrîn', 'backgrounds/card-zeytunen-efrine.webp', 150, 8],
  ['bg-card-baxe-hinaran', 'Baxê Hinaran', 'Pomegranate orchard', 'backgrounds/card-baxe-hinaran.webp', 150, 9],
  ['bg-card-seva-gusterkan', 'Şeva Gûstêrkan', 'Night of the fireflies', 'backgrounds/card-seva-gusterkan.webp', 120, 10],
  ['bg-card-quling', 'Quling', 'Cranes over the mountains', 'backgrounds/card-quling.webp', 120, 11],
];

/** Moves every background but these and the members' own along the shop's order. */
const move = (pgm, places) =>
  pgm.db.query(
    `UPDATE shop_items SET display_order = GREATEST(0, display_order + $1)
      WHERE category = 'background' AND sku <> ALL($2) AND sku NOT LIKE 'bg-plus-%'`,
    [places, BACKGROUNDS.map(([sku]) => sku)],
  );

export const up = async (pgm) => {
  await move(pgm, BACKGROUNDS.length);
  for (const [sku, name, description, assetKey, price, displayOrder] of BACKGROUNDS) {
    await pgm.db.query(
      `INSERT INTO shop_items
         (sku, name, description, category, currency, price, is_unique, active, in_stock,
          asset_key, premium_only, display_order)
       VALUES ($1,$2,$3,'background','zer',$4,true,true,true,$5,true,$6)
       ON CONFLICT (sku) DO UPDATE SET
         name = EXCLUDED.name, description = EXCLUDED.description,
         asset_key = EXCLUDED.asset_key, display_order = EXCLUDED.display_order`,
      [sku, name, description, price, assetKey, displayOrder],
    );
  }
};

export const down = async (pgm) => {
  const skus = BACKGROUNDS.map(([sku]) => sku);
  await pgm.db.query(`UPDATE users SET equipped_background_sku = NULL WHERE equipped_background_sku = ANY($1)`, [skus]);
  await pgm.db.query(`DELETE FROM user_entitlements WHERE sku = ANY($1)`, [skus]);
  await pgm.db.query(`DELETE FROM shop_items WHERE sku = ANY($1)`, [skus]);
  await move(pgm, -BACKGROUNDS.length);
};
