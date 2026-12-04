/**
 * The royal set Hevalo+ members wear (shared plus.ts `PLUS_ONLY_SKUS`): a crown, a crown ring, royal velvet and the
 * gold Hevalo+ tag. They are never sold: out of stock, so no shop, gift or bundle offers them, and the server lets
 * only a member wear them (cosmetics/access.ts). The art is drawn by scripts/generate-cosmetic-art.mjs.
 *
 * The data is frozen here rather than read from api/content/cosmetics.json, so this migration keeps meaning what it
 * meant (api/src/cosmetics/catalogue.test.ts checks the two agree today).
 */

/** [sku, category, name, description, assetKey, displayOrder] */
export const ROYAL = [
  ['icon-plus-tac', 'icon', 'Tac', 'Crown', 'icons/plus-tac.png', 0],
  ['frame-plus-tac', 'frame', 'Xeleka Tacê', 'Crown ring', 'frames/plus-tac.png', 1],
  ['bg-plus-qedife', 'background', 'Qedîfeya Şahane', 'Royal velvet', 'backgrounds/plus-qedife.webp', 2],
  ['tag-plus', 'tag', 'Hevalo+', 'Member', null, 3],
];

export const up = async (pgm) => {
  for (const [sku, category, name, description, assetKey, displayOrder] of ROYAL) {
    await pgm.db.query(
      `INSERT INTO shop_items
         (sku, name, description, category, currency, price, is_unique, active, in_stock,
          asset_key, premium_only, display_order)
       VALUES ($1,$2,$3,$4,'zer',0,true,true,false,$5,true,$6)
       ON CONFLICT (sku) DO UPDATE SET
         name = EXCLUDED.name, description = EXCLUDED.description, category = EXCLUDED.category,
         asset_key = EXCLUDED.asset_key, display_order = EXCLUDED.display_order,
         price = 0, in_stock = false, premium_only = true`,
      [sku, name, description, category, assetKey, displayOrder],
    );
  }
};

export const down = async (pgm) => {
  const skus = ROYAL.map(([sku]) => sku);
  await pgm.db.query(
    `UPDATE users SET
       equipped_icon_sku = CASE WHEN equipped_icon_sku = ANY($1) THEN NULL ELSE equipped_icon_sku END,
       equipped_frame_sku = CASE WHEN equipped_frame_sku = ANY($1) THEN NULL ELSE equipped_frame_sku END,
       equipped_background_sku = CASE WHEN equipped_background_sku = ANY($1) THEN NULL ELSE equipped_background_sku END,
       equipped_tag_sku = CASE WHEN equipped_tag_sku = ANY($1) THEN NULL ELSE equipped_tag_sku END
     WHERE equipped_icon_sku = ANY($1) OR equipped_frame_sku = ANY($1) OR equipped_background_sku = ANY($1)
        OR equipped_tag_sku = ANY($1)`,
    [skus],
  );
  await pgm.db.query(`DELETE FROM user_entitlements WHERE sku = ANY($1)`, [skus]);
  await pgm.db.query(`DELETE FROM shop_items WHERE sku = ANY($1)`, [skus]);
};
