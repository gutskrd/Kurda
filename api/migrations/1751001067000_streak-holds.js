/**
 * Rest days and planned breaks (shared streak-holds.ts): days chosen ahead on which a learner's streak waits instead of
 * breaking. A weekly rest day is a row with its weekday that holds until replaced (ends_on stays null while in force);
 * a break holds every day from starts_on to ends_on. No reason for a break is kept. Rows stay after they end, so the
 * streak and the week row read past days by the rules that held then.
 */

export const up = (pgm) => {
  pgm.createTable('streak_holds', {
    id: { type: 'bigserial', primaryKey: true },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true, check: "kind IN ('rest', 'break')" },
    weekday: { type: 'smallint', check: 'weekday BETWEEN 0 AND 6' },
    starts_on: { type: 'date', notNull: true },
    ends_on: { type: 'date' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('streak_holds', 'streak_holds_shape', {
    check: "(kind = 'rest' AND weekday IS NOT NULL) OR (kind = 'break' AND weekday IS NULL AND ends_on IS NOT NULL)",
  });
  pgm.addConstraint('streak_holds', 'streak_holds_order', { check: 'ends_on IS NULL OR ends_on >= starts_on' });
  pgm.createIndex('streak_holds', ['user_id', 'starts_on']);
};

export const down = (pgm) => {
  pgm.dropTable('streak_holds');
};
