/**
 * Reactions on messages, and unsending them (chat/reactions.ts).
 *
 * A reaction is one emoji per person per message, in a direct chat or a group, and goes with its message or its person.
 * `dm_messages.deleted_at` marks a direct message its writer unsent, as `group_messages.deleted_at` already marks a group
 * message removed; `group_messages.deleted_by` tells an author's own unsend apart from a moderator's removal.
 */
export const up = (pgm) => {
  pgm.addColumns('dm_messages', { deleted_at: { type: 'timestamptz' } });
  pgm.addColumns('group_messages', { deleted_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' } });

  for (const [table, messages] of [
    ['dm_message_reactions', 'dm_messages'],
    ['group_message_reactions', 'group_messages'],
  ]) {
    pgm.createTable(table, {
      message_id: { type: 'uuid', notNull: true, references: messages, onDelete: 'CASCADE' },
      user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
      emoji: { type: 'text', notNull: true },
      created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    });
    pgm.addConstraint(table, `${table}_pkey`, { primaryKey: ['message_id', 'user_id'] });
    // a person's reactions, so a deleted account's go with it without a scan
    pgm.createIndex(table, ['user_id']);
  }
};

export const down = (pgm) => {
  pgm.dropTable('group_message_reactions');
  pgm.dropTable('dm_message_reactions');
  pgm.dropColumns('group_messages', ['deleted_by']);
  pgm.dropColumns('dm_messages', ['deleted_at']);
};
