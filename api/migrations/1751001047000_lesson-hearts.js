/**
 * Hearts in lessons, and the potion that fills them again (@kurda/shared lesson-hearts.ts, api/src/potions).
 *
 * A session started by an app that shows hearts has `with_hearts`; its hearts left are worked out from its first
 * answers that missed and `hearts_added`, what potions brought back, so nothing is counted twice. Sessions started
 * before, or by an app that has no hearts yet, keep none. `user_potions` holds how many potions a learner has, found in
 * quest chests; `potion_ledger` records each one found or drunk, and its unique reference makes each happen once.
 */

export const up = (pgm) => {
  pgm.addColumns('lesson_sessions', {
    with_hearts: { type: 'boolean', notNull: true, default: false },
    hearts_added: { type: 'smallint', notNull: true, default: 0, check: 'hearts_added >= 0' },
  });

  pgm.createTable('user_potions', {
    user_id: { type: 'uuid', primaryKey: true, references: 'users', onDelete: 'CASCADE' },
    quantity: { type: 'integer', notNull: true, check: 'quantity >= 0' },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createTable('potion_ledger', {
    id: { type: 'bigserial', primaryKey: true },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    // one found is +1, one drunk is -1
    delta: { type: 'smallint', notNull: true, check: 'delta <> 0' },
    reason: { type: 'text', notNull: true, check: "reason IN ('chest','drink')" },
    // what it was for: the quest for a chest, the session and its state for a drink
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
