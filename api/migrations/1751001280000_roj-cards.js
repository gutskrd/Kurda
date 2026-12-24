/**
 * A card on someone's day (shared/src/roj.ts `RojCard`): a lesson, a chapter or the whole road finished, or their garden
 * as it stood. `card` is written by the server alone (api/src/roj/cards.ts) and stays as it was that day.
 */
const KINDS = ['photo', 'rubiru', 'words'];
const kindCheck = (pgm, kinds) => {
  pgm.dropConstraint('roj_items', 'roj_items_kind_check');
  pgm.addConstraint('roj_items', 'roj_items_kind_check', { check: `kind IN (${kinds.map((k) => `'${k}'`).join(',')})` });
};
const PICTURES = `WHEN 'photo' THEN picture_key IS NOT NULL AND face_key IS NULL AND ground IS NULL
      WHEN 'rubiru' THEN picture_key IS NOT NULL AND face_key IS NOT NULL AND face_key <> picture_key AND ground IS NULL`;

export const shorthands = undefined;

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const up = (pgm) => {
  pgm.addColumn('roj_items', { card: { type: 'jsonb' } });
  pgm.dropConstraint('roj_items', 'roj_items_shape');
  kindCheck(pgm, [...KINDS, 'card']);
  pgm.addConstraint('roj_items', 'roj_items_shape', {
    check: `(card IS NOT NULL) = (kind = 'card') AND CASE kind
      ${PICTURES}
      WHEN 'words' THEN picture_key IS NULL AND face_key IS NULL AND ground IS NOT NULL
      ELSE picture_key IS NULL AND face_key IS NULL AND ground IS NULL END`,
  });
};

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const down = (pgm) => {
  pgm.sql(`DELETE FROM roj_items WHERE kind = 'card'`);
  pgm.dropConstraint('roj_items', 'roj_items_shape');
  kindCheck(pgm, KINDS);
  pgm.addConstraint('roj_items', 'roj_items_shape', {
    check: `CASE kind
      ${PICTURES}
      ELSE picture_key IS NULL AND face_key IS NULL AND ground IS NOT NULL END`,
  });
  pgm.dropColumn('roj_items', 'card');
};
