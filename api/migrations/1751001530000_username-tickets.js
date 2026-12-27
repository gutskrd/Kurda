/**
 * Free username changes the team gives: each one pays for a single change, instead of the Zêr one costs. A person holds
 * at most one that is still unused. They go when the account does. Giving one goes in the decision log as
 * 'username_ticket'.
 */

/** The decision log's actions as of migration 1751001180000, and the one this adds. */
const ACTIONS_BEFORE = [
  'warn', 'mute', 'temp_ban', 'perm_ban', 'unban', 'wallet_adjust', 'auto_mute', 'auto_suspend', 'item_grant', 'item_revoke',
  'content_removal', 'post_mute', 'feature_limit', 'unmute', 'lift_chat_mute', 'revoke_sanction', 'approve_ban', 'reject_ban',
  'case_decision', 'case_reopen', 'case_escalate', 'csam', 'caring_message', 'appeal_decision', 'session_revoke', 'role_grant',
  'role_revoke', 'plus_grant', 'possible_return_hold', 'possible_return_cleared', 'possible_return_same', 'linked_ban',
  'trusted_network_add', 'trusted_network_remove', 'permissions_change',
];
const actionCheck = (actions) => `action IN (${actions.map((a) => `'${a}'`).join(',')})`;

export const up = (pgm) => {
  pgm.createTable('username_tickets', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    given_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    reason: { type: 'text', notNull: true, check: 'char_length(reason) BETWEEN 1 AND 500' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    used_at: { type: 'timestamptz' },
  });
  pgm.createIndex('username_tickets', 'user_id', { name: 'username_tickets_unused', unique: true, where: 'used_at IS NULL' });
  pgm.createIndex('username_tickets', 'given_by', { where: 'given_by IS NOT NULL' });
  pgm.dropConstraint('admin_actions', 'admin_actions_action_check');
  pgm.addConstraint('admin_actions', 'admin_actions_action_check', { check: actionCheck([...ACTIONS_BEFORE, 'username_ticket']) });
};

export const down = (pgm) => {
  pgm.dropConstraint('admin_actions', 'admin_actions_action_check');
  // The history is append-only: rows already written stay, and only new ones are held to the old list.
  pgm.sql(`ALTER TABLE admin_actions ADD CONSTRAINT admin_actions_action_check CHECK (${actionCheck(ACTIONS_BEFORE)}) NOT VALID`);
  pgm.dropTable('username_tickets');
};
