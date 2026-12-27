/**
 * Private accounts (friends/service.ts): what somebody posts is for the people they let in, and following them is asked for.
 *
 * `follow_requests` holds who asked whom. A request is waiting until it is let in, which makes it a row of `friendships`,
 * declined, which the person who asked is never told, or withdrawn. A declined one keeps its row, so that asking again
 * soon is not put before them a second time.
 *
 * Minors start private: under 18 only friends see what they write in any case, and so it does not open to everybody on
 * the day they turn 18 without their choosing it.
 */
export const up = (pgm) => {
  pgm.addColumns('users', { private_account: { type: 'boolean', notNull: true, default: false } });
  pgm.sql(`
    UPDATE users SET private_account = true
     WHERE birth_year IS NOT NULL
       AND extract(year FROM now() AT TIME ZONE 'UTC')::int - birth_year
           - CASE WHEN extract(month FROM now() AT TIME ZONE 'UTC')::int <= birth_month THEN 1 ELSE 0 END < 18`);
  pgm.createTable('follow_requests', {
    from_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    to_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    declined_at: { type: 'timestamptz' },
    withdrawn_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('follow_requests', 'follow_requests_pkey', { primaryKey: ['from_id', 'to_id'] });
  pgm.addConstraint('follow_requests', 'follow_requests_two_people', { check: 'from_id <> to_id' });
  pgm.createIndex('follow_requests', ['to_id', { name: 'created_at', sort: 'DESC' }], { name: 'follow_requests_waiting', where: 'declined_at IS NULL AND withdrawn_at IS NULL' });
};

export const down = (pgm) => {
  pgm.dropTable('follow_requests');
  pgm.dropColumns('users', ['private_account']);
};
