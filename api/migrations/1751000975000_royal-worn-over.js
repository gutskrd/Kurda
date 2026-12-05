/**
 * What a member wore before putting on a piece of the royal set, by slot (`{"background": "bg-…", "frame": null}`), so
 * the take-off when membership ends puts it back (api/src/cosmetics/royal-take-off.ts). Null when no royal piece is on.
 */

export const up = (pgm) => {
  pgm.addColumn('users', { royal_worn_over: { type: 'jsonb' } });
};

export const down = (pgm) => {
  pgm.dropColumn('users', 'royal_worn_over');
};
