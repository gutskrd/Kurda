/**
 * The owner's per-person changes to what a member of staff may do (shared staff-permissions.ts): one row per person and
 * permission, adding it ('allow') or taking it away ('deny') on top of what their roles bring. A recording permission
 * may be limited to some voices, and any change may lapse at a set time. Who changed what, and why, goes in the decision
 * log as 'permissions_change'.
 */

/** The decision log's actions as of migration 1751000760000, and the one this adds. */
const ACTIONS_BEFORE = [
  'warn', 'mute', 'temp_ban', 'perm_ban', 'unban', 'wallet_adjust', 'auto_mute', 'auto_suspend', 'item_grant', 'item_revoke',
  'content_removal', 'post_mute', 'feature_limit', 'unmute', 'lift_chat_mute', 'revoke_sanction', 'approve_ban', 'reject_ban',
  'case_decision', 'case_reopen', 'case_escalate', 'csam', 'caring_message', 'appeal_decision', 'session_revoke', 'role_grant',
  'role_revoke', 'plus_grant', 'possible_return_hold', 'possible_return_cleared', 'possible_return_same', 'linked_ban',
  'trusted_network_add', 'trusted_network_remove',
];
const ACTIONS_AFTER = [...ACTIONS_BEFORE, 'permissions_change'];
const actionCheck = (actions) => `action IN (${actions.map((a) => `'${a}'`).join(',')})`;

export const up = (pgm) => {
  pgm.createTable('staff_permissions', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    permission: { type: 'text', notNull: true },
    effect: { type: 'text', notNull: true },
    voices: { type: 'text[]' },
    expires_at: { type: 'timestamptz' },
    set_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    set_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('staff_permissions', 'staff_permissions_pkey', { primaryKey: ['user_id', 'permission'] });
  pgm.addConstraint('staff_permissions', 'staff_permissions_effect', { check: "effect IN ('allow', 'deny')" });
  pgm.addConstraint('staff_permissions', 'staff_permissions_permission', { check: "permission ~ '^[a-z]+\\.[a-z]+$'" });
  pgm.addConstraint('staff_permissions', 'staff_permissions_voices', { check: "voices IS NULL OR (effect = 'allow' AND cardinality(voices) BETWEEN 1 AND 20)" });

  pgm.dropConstraint('admin_actions', 'admin_actions_action_check');
  pgm.addConstraint('admin_actions', 'admin_actions_action_check', { check: actionCheck(ACTIONS_AFTER) });
};

export const down = (pgm) => {
  pgm.dropConstraint('admin_actions', 'admin_actions_action_check');
  // the history is append-only: rows already written stay, and only new ones are held to the old list
  pgm.sql(`ALTER TABLE admin_actions ADD CONSTRAINT admin_actions_action_check CHECK (${actionCheck(ACTIONS_BEFORE)}) NOT VALID`);
  pgm.dropTable('staff_permissions');
};
