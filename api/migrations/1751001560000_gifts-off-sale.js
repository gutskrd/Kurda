/**
 * Thirteen gifts come off sale for good: the animals but the pigeon, the sky, the music and the kelek. They are retired
 * rather than deleted, so those who were given one keep it and its picture (shared GIFTS marks them retired). The
 * retirement carries a fixed time, so `down` puts back on sale only what this retired.
 */

const RETIRED_HERE = "TIMESTAMPTZ '2026-12-27 12:00:00+00'";
const SKUS = ['pisik', 'kew', 'pezkovi', 'hesp', 'sterk', 'keskesor', 'pet', 'heyv', 'roj', 'kadiz', 'def', 'saz', 'kelek'].map((id) => `'gift-${id}'`).join(', ');

export const up = (pgm) => {
  pgm.sql(`UPDATE shop_items SET active = false, in_stock = false, retired_at = ${RETIRED_HERE} WHERE sku IN (${SKUS}) AND retired_at IS NULL`);
};

export const down = (pgm) => {
  pgm.sql(`UPDATE shop_items SET active = true, in_stock = true, retired_at = NULL WHERE sku IN (${SKUS}) AND retired_at = ${RETIRED_HERE}`);
};
