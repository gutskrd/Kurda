/**
 * "Kurdish and you" (shared/src/kurdish-sign.ts): how somebody lives with the language, in their own choice of four equal
 * answers, shown to their friends. NULL until they choose one, and again when they take it off.
 */
export const shorthands = undefined;

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const up = (pgm) => {
  pgm.addColumn('users', { kurdish_sign: { type: 'text', check: `kurdish_sign IN ('speak','hear','voice','start')` } });
};

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const down = (pgm) => {
  pgm.dropColumn('users', 'kurdish_sign');
};
