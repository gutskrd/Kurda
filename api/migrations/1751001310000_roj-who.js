/**
 * Who a Roj is for (shared/src/roj.ts `RojWho`): `audience` sees it while its day runs, and `answers` may react to it.
 * Everything shared before went to friends, who could react.
 */
export const shorthands = undefined;

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const up = (pgm) => {
  pgm.addColumns('roj_items', {
    audience: { type: 'text', notNull: true, default: 'friends', check: "audience IN ('friends','everyone')" },
    answers: { type: 'text', notNull: true, default: 'friends', check: "answers IN ('everyone','friends','nobody')" },
  });
  pgm.addConstraint('roj_items', 'roj_items_who', { check: "audience = 'everyone' OR answers <> 'everyone'" });
};

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const down = (pgm) => {
  pgm.dropConstraint('roj_items', 'roj_items_who');
  pgm.dropColumns('roj_items', ['audience', 'answers']);
};
