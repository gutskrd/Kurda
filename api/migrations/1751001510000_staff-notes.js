/**
 * Staff notes: what the people running Hevalo write down in the console, for the whole team or for themselves alone,
 * about the work or about one account. A note about an account goes when that account does.
 */

export const up = (pgm) => {
  pgm.createTable('staff_notes', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    author_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true, check: "kind IN ('team','private')" },
    body: { type: 'text', notNull: true, check: 'char_length(body) BETWEEN 1 AND 4000' },
    pinned: { type: 'boolean', notNull: true, default: false },
    person_id: { type: 'uuid', references: 'users', onDelete: 'CASCADE' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    edited_at: { type: 'timestamptz' },
  });
  pgm.createIndex('staff_notes', 'author_id');
  pgm.createIndex('staff_notes', 'person_id', { where: 'person_id IS NOT NULL' });
};

export const down = (pgm) => {
  pgm.dropTable('staff_notes');
};
