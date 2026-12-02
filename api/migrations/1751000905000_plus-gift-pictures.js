/**
 * The Hevalo+ gifts' pictures (shared PLUS_GIFT_ART), drawn among the gifts' and shipped with the website, so the gift
 * bag, the cards and the collection serve them as any gift's picture. Only a row that has no picture of its own yet.
 */

const PICTURES = [
  ['plus-gift-month', 'gifts/made-35-plus-month.png'],
  ['plus-gift-year', 'gifts/made-36-plus-year.png'],
];

export const up = (pgm) => {
  for (const [sku, key] of PICTURES) {
    pgm.sql(`UPDATE shop_items SET asset_key = '${key}' WHERE sku = '${sku}' AND category = 'plus_gift' AND asset_key IS NULL`);
  }
};

export const down = (pgm) => {
  for (const [sku, key] of PICTURES) {
    pgm.sql(`UPDATE shop_items SET asset_key = NULL WHERE sku = '${sku}' AND asset_key = '${key}'`);
  }
};
