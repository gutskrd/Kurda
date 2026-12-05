/**
 * Two rules that keep Hevalo+ paid for. A store subscription records whether its current period is a free trial, so
 * the members' box waits for a paid one; and every adult or teen brought into a family is logged against its owner, so
 * one plan cannot hand membership to a stream of people (`FAMILY_JOINS_PER_YEAR`, @kurda/shared family.ts). Today's
 * members are logged as having joined when they did.
 */

export const up = (pgm) => {
  pgm.addColumn('plus_subscriptions', { trial: { type: 'boolean', notNull: true, default: false } });

  pgm.createTable('family_joins', {
    id: { type: 'bigserial', primaryKey: true },
    owner_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    joined_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createIndex('family_joins', ['owner_id', 'joined_at']);
  pgm.sql(`
    INSERT INTO family_joins (owner_id, joined_at)
    SELECT f.owner_id, fm.joined_at FROM family_members fm JOIN families f ON f.id = fm.family_id
     WHERE fm.role IN ('adult', 'teen')
  `);
};

export const down = (pgm) => {
  pgm.dropTable('family_joins');
  pgm.dropColumn('plus_subscriptions', 'trial');
};
