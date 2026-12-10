/**
 * Hearts in lessons, and the potions that bring them back (@kurda/shared lesson-hearts.ts, api/src/potions).
 *
 * A session started by an app that shows hearts has `with_hearts`; its hearts left are worked out from its first
 * answers that missed and `hearts_added`, what potions brought back, so nothing is counted twice. Sessions started
 * before, or by an app that has no hearts yet, keep none. `user_potions` holds a learner's potions; a learner without
 * rows has never been given the welcome ones. `potion_ledger` records every potion earned or drunk, and its unique
 * reference makes each grant and each drink happen once.
 */

export const up = (pgm) => {
  pgm.addColumns('lesson_sessions', {
    with_hearts: { type: 'boolean', notNull: true, default: false },
    hearts_added: { type: 'smallint', notNull: true, default: 0, check: 'hearts_added >= 0' },
  });

  pgm.createTable('user_potions', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true, check: "kind IN ('drop','heart')" },
    quantity: { type: 'integer', notNull: true, check: 'quantity >= 0' },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('user_potions', 'user_potions_pkey', { primaryKey: ['user_id', 'kind'] });

  pgm.createTable('potion_ledger', {
    id: { type: 'bigserial', primaryKey: true },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true, check: "kind IN ('drop','heart')" },
    // one earned is +1, one drunk is -1
    delta: { type: 'smallint', notNull: true, check: 'delta <> 0' },
    reason: { type: 'text', notNull: true, check: "reason IN ('welcome','flawless','chest','drink')" },
    // what it was for: the day and its count for a flawless lesson, the quest for a chest, the session for a drink
    ref: { type: 'text', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('potion_ledger', 'potion_ledger_once', { unique: ['user_id', 'reason', 'ref'] });
};

export const down = (pgm) => {
  pgm.dropTable('potion_ledger');
  pgm.dropTable('user_potions');
  pgm.dropColumns('lesson_sessions', ['with_hearts', 'hearts_added']);
};
