/**
 * The deer gift ('Ask') comes off sale for good: its picture fell short of the other gifts. It is retired rather than
 * deleted, so those who were given one keep it and its picture (shared GIFTS marks it retired). The retirement carries
 * a fixed time, so `down` puts back on sale only what this retired.
 */

const RETIRED_HERE = "TIMESTAMPTZ '2026-12-07 00:00:00+00'";

export const up = (pgm) => {
  pgm.sql(`UPDATE shop_items SET active = false, in_stock = false, retired_at = ${RETIRED_HERE} WHERE sku = 'gift-ask' AND retired_at IS NULL`);
};

export const down = (pgm) => {
  pgm.sql(`UPDATE shop_items SET active = true, in_stock = true, retired_at = NULL WHERE sku = 'gift-ask' AND retired_at = ${RETIRED_HERE}`);
};
