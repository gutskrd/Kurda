/**
 * Two people who follow each other are friends, and what stands between two people is one row keyed on the ordered pair
 * (lo < hi): `pending` while only `requested_by` follows the other, `accepted` once both do. Blocks are directional and live
 * in their own table.
 */

export interface Pair {
  lo: string;
  hi: string;
  /** true when the first argument is the low (canonical) side. */
  aIsLo: boolean;
}

/** Canonical ordering of two user ids so what stands between them is one row either way. */
export function canonicalPair(a: string, b: string): Pair {
  return a < b ? { lo: a, hi: b, aIsLo: true } : { lo: b, hi: a, aIsLo: false };
}
